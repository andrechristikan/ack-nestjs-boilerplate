import { HttpException, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import stripAnsi from 'strip-ansi';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import {
    LoggerMessageDecorationRegex,
    LoggerMessageLineNumberPrefixRegex,
    LoggerMessageWhitespaceRegex,
    LoggerRedactMaxArrayLength,
    LoggerRedactMaxDepth,
    LoggerRedactedValue,
    LoggerSensitiveFields,
} from '@common/logger/constants/logger.constant';
import { LoggerUrlUtil } from '@common/logger/utils/logger.url.util';
import { EnumLoggerSeverity } from '@common/logger/enums/logger.enum';
import type { IRequestApp } from '@common/request/interfaces/request.interface';
import type {
    ILoggerError,
    ILoggerRedacted,
    ILoggerRequest,
    ILoggerResponse,
    ILoggerSerializedError,
} from '@common/logger/interfaces/logger.interface';

@Injectable()
export class LoggerUtil {
    private readonly sensitiveFields = new Set(
        LoggerSensitiveFields.map(field => field.toLowerCase())
    );

    constructor(private readonly loggerUrlUtil: LoggerUrlUtil) {}

    private redactNested(value: unknown, depth: number): ILoggerRedacted {
        if (typeof value === 'bigint') {
            return String(value);
        }

        if (
            typeof value === 'string' ||
            typeof value === 'number' ||
            typeof value === 'boolean'
        ) {
            return value;
        }

        if (typeof value !== 'object' || value === null) {
            return null;
        }

        if (value instanceof Date) {
            return value.toISOString();
        }

        if (value instanceof RegExp) {
            return String(value);
        }

        if (depth >= LoggerRedactMaxDepth) {
            return LoggerRedactedValue;
        }

        if (value instanceof Buffer) {
            return { buffer: '[BUFFER]' };
        }

        if (Array.isArray(value)) {
            const items = value
                .slice(0, LoggerRedactMaxArrayLength)
                .map(item => this.redactNested(item, depth + 1));

            if (value.length > LoggerRedactMaxArrayLength) {
                items.push({
                    truncated: `...[TRUNCATED] - total length ${value.length}`,
                });
            }

            return items;
        }

        return Object.fromEntries(
            Object.entries(value).flatMap(
                ([key, item]): [string, ILoggerRedacted][] => {
                    const hasSensitiveKey = this.sensitiveFields.has(
                        key.toLowerCase()
                    );
                    if (hasSensitiveKey) {
                        return [[key, LoggerRedactedValue]];
                    }

                    if (
                        item === undefined ||
                        typeof item === 'function' ||
                        typeof item === 'symbol'
                    ) {
                        return [];
                    }

                    if (typeof item === 'string') {
                        return [[key, this.sanitizeString(item)]];
                    }

                    return [[key, this.redactNested(item, depth + 1)]];
                }
            )
        );
    }

    private extractClientIp(request: IRequestApp): string {
        if (request.ip) {
            return request.ip;
        }

        if (request.socket?.remoteAddress) {
            return request.socket.remoteAddress;
        }

        return 'unknown';
    }

    private serializeRoute(request: IRequestApp): string {
        const routePath: unknown = request.route?.path;
        if (typeof routePath === 'string') {
            return `${request.baseUrl}${routePath}`;
        }

        return this.loggerUrlUtil.maskUrl(request.originalUrl ?? request.url);
    }

    private serializeParams(
        params: Record<string, string> | null
    ): Record<string, string> {
        return Object.fromEntries(
            Object.keys(params ?? {}).map(key => [key, LoggerRedactedValue])
        );
    }

    private sanitizeString(message: string): string {
        return stripAnsi(message)
            .replaceAll(LoggerMessageDecorationRegex, '')
            .replaceAll(LoggerMessageLineNumberPrefixRegex, '')
            .replaceAll(LoggerMessageWhitespaceRegex, ' ')
            .trim();
    }

    sanitizeMessage(message: unknown): unknown {
        if (typeof message === 'string') {
            return this.sanitizeString(message);
        }

        return message;
    }

    /** Replaces every `LoggerSensitiveFields` key at any depth with `LoggerRedactedValue`; an object nested `LoggerRedactMaxDepth` levels deep is replaced whole, and an array is cut at `LoggerRedactMaxArrayLength` items. A `Date` becomes its ISO string, a `RegExp` and a `bigint` their string; an `undefined`, function, or symbol drops its object key and becomes `null` in an array. */
    redactValue(value: unknown): ILoggerRedacted {
        return this.redactNested(value, 0);
    }

    serializeRequest(request: IRequestApp): ILoggerRequest {
        const route = this.serializeRoute(request);
        let referer: string | null = null;
        if (request.headers.referer) {
            referer = this.loggerUrlUtil.maskUrl(request.headers.referer);
        }
        const clientIp = this.extractClientIp(request);
        const query = this.redactValue(request.query);
        const params = this.serializeParams(request.params);
        const headers = this.redactValue(request.headers);

        return {
            method: request.method,
            route,
            userAgent: request.headers['user-agent'] ?? null,
            contentType: request.headers?.['content-type'] ?? null,
            referer,
            ip: clientIp,
            query,
            params,
            headers,
        };
    }

    serializeResponse(response: Response): ILoggerResponse {
        const headers = this.redactValue(response.getHeaders());

        return {
            httpCode: response.statusCode,
            contentLength: response.getHeader('content-length') ?? null,
            responseTime: response.getHeader('X-Response-Time') ?? null,
            headers,
        };
    }

    serializeError(error: Error, depth = 0): ILoggerSerializedError {
        const message = this.sanitizeString(error.message);
        const loggerError = error as ILoggerError;
        const isAppError = error instanceof AppBaseException;
        const httpStatus = isAppError
            ? error.httpStatus
            : (loggerError.status ?? loggerError.response?.statusCode);
        const defaultError: ILoggerSerializedError = {
            type: error.name,
            message,
            ...(httpStatus !== undefined && { httpStatus }),
            ...(isAppError && { statusCode: error.statusCode }),
            ...(loggerError.code !== undefined && {
                errorCode: loggerError.code,
            }),
            ...(error.stack !== undefined && { stack: error.stack }),
        };

        if (error instanceof HttpException) {
            const response = error.getResponse() as { _error?: unknown };
            if (response._error) {
                defaultError.stack = String(response._error);
            }
        }

        if (error.cause !== undefined && depth < LoggerRedactMaxDepth) {
            const cause: unknown = error.cause;
            if (cause instanceof Error) {
                const serializedCause = this.serializeError(cause, depth + 1);
                defaultError.cause = serializedCause;
            } else {
                const redactedCause = this.redactValue(cause);
                defaultError.cause = redactedCause;
            }
        }

        return defaultError;
    }

    mapLevelToSeverity(level: number): string {
        if (level >= 60) {
            return EnumLoggerSeverity.critical.toUpperCase();
        } else if (level >= 50) {
            return EnumLoggerSeverity.error.toUpperCase();
        } else if (level >= 40) {
            return EnumLoggerSeverity.warning.toUpperCase();
        } else if (level >= 30) {
            return EnumLoggerSeverity.info.toUpperCase();
        } else if (level >= 20) {
            return EnumLoggerSeverity.debug.toUpperCase();
        }

        return EnumLoggerSeverity.trace.toUpperCase();
    }
}
