import { HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import stripAnsi from 'strip-ansi';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import {
    LoggerMessageDecorationRegex,
    LoggerMessageLineNumberPrefixRegex,
    LoggerMessageWhitespaceRegex,
    LoggerRedactedValue,
    LoggerSensitiveFields,
} from '@common/logger/constants/logger.constant';
import { LoggerUrlUtil } from '@common/logger/utils/logger.url.util';
import { EnumLoggerSeverity } from '@common/logger/enums/logger.enum';
import { RequestWildcard } from '@common/request/constants/request.constant';
import { EnumRequestHeader } from '@common/request/enums/request.enum';
import { EnumResponseHeader } from '@common/response/enums/response.enum';
import type { IRequestApp } from '@common/request/interfaces/request.interface';
import type {
    ILoggerError,
    ILoggerRedacted,
    ILoggerRequest,
    ILoggerRequestTarget,
    ILoggerResponse,
    ILoggerSerializedError,
} from '@common/logger/interfaces/logger.interface';

@Injectable()
export class LoggerUtil {
    private readonly sensitiveFields = new Set(
        LoggerSensitiveFields.map(field => field.toLowerCase())
    );

    private readonly redactMaxDepth: number;
    private readonly redactMaxArrayLength: number;

    constructor(
        private readonly loggerUrlUtil: LoggerUrlUtil,
        private readonly configService: ConfigService
    ) {
        this.redactMaxDepth = this.configService.get<number>(
            'logger.redactMaxDepth'
        )!;
        this.redactMaxArrayLength = this.configService.get<number>(
            'logger.redactMaxArrayLength'
        )!;
    }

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

        if (depth >= this.redactMaxDepth) {
            return LoggerRedactedValue;
        }

        if (value instanceof Buffer) {
            return { buffer: '[BUFFER]' };
        }

        if (Array.isArray(value)) {
            const items = value
                .slice(0, this.redactMaxArrayLength)
                .map(item => this.redactNested(item, depth + 1));

            if (value.length > this.redactMaxArrayLength) {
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

    private matchRoute(request: IRequestApp): string | null {
        const routePath: unknown = request.route?.path;
        if (
            typeof routePath === 'string' &&
            !routePath.includes(RequestWildcard)
        ) {
            return `${request.baseUrl}${routePath}`;
        }

        return null;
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

    /** Replaces every `LoggerSensitiveFields` key at any depth with `LoggerRedactedValue`; an object nested `logger.redactMaxDepth` levels deep is replaced whole, and an array is cut at `logger.redactMaxArrayLength` items. A `Date` becomes its ISO string, a `RegExp` and a `bigint` their string; an `undefined`, function, or symbol drops its object key and becomes `null` in an array. */
    redactValue(value: unknown): ILoggerRedacted {
        return this.redactNested(value, 0);
    }

    serializeRequest(request: IRequestApp): ILoggerRequest {
        let referer: string | null = null;
        if (request.headers[EnumRequestHeader.referer]) {
            referer = this.loggerUrlUtil.redactUrl(
                request.headers[EnumRequestHeader.referer],
                null
            );
        }
        const clientIp = this.extractClientIp(request);
        const headers = this.redactValue(request.headers);

        return {
            method: request.method,
            userAgent: request.headers[EnumRequestHeader.userAgent] ?? null,
            contentType:
                request.headers?.[EnumRequestHeader.contentType] ?? null,
            referer,
            ip: clientIp,
            headers,
        };
    }

    /** Reads `request.route`, so the caller runs it once the response finishes; a request still in the logger middleware carries the wildcard route, and a route path holding `*` (NestJS's not-found handler) is no template. */
    serializeRequestTarget(request: IRequestApp): ILoggerRequestTarget {
        const template = this.matchRoute(request);
        const originalUrl = request.originalUrl ?? request.url;

        const unmatchedPath = this.loggerUrlUtil.extractPath(originalUrl);
        const url = this.loggerUrlUtil.redactUrl(originalUrl, template);

        return { route: template ?? unmatchedPath, url };
    }

    serializeResponse(response: Response): ILoggerResponse {
        const headers = this.redactValue(response.getHeaders());

        return {
            httpCode: response.statusCode,
            contentLength:
                response.getHeader(EnumResponseHeader.contentLength) ?? null,
            responseTime:
                response.getHeader(EnumResponseHeader.responseTime) ?? null,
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

        if (error.cause !== undefined && depth < this.redactMaxDepth) {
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
