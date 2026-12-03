import type { Options } from 'pino-http';

export interface ILoggerDebugInfo {
    memory: {
        rss: number;
        heapUsed: number;
    };
    uptime: number;
}

export interface ILoggerError extends Error {
    status?: number;
    code?: string | number;
    response?: { statusCode?: number };
}

export type ILoggerRedacted =
    | string
    | number
    | boolean
    | null
    | ILoggerRedacted[]
    | { [key: string]: ILoggerRedacted };

export interface ILoggerRequest {
    method: string;
    route: string;
    userAgent: string | null;
    contentType: string | null;
    referer: string | null;
    ip: string;
    query: ILoggerRedacted;
    params: Record<string, string>;
    headers: ILoggerRedacted;
}

export interface ILoggerResponse {
    httpCode: number;
    contentLength: number | string | string[] | null;
    responseTime: number | string | string[] | null;
    headers: ILoggerRedacted;
}

export interface ILoggerSerializedError {
    type: string;
    message: string;
    httpStatus?: number;
    statusCode?: number;
    errorCode?: string | number;
    stack?: string;
    cause?: ILoggerSerializedError | ILoggerRedacted;
}

export interface ILoggerMixin {
    level: number;
    requestId: string | null;
    correlationId: string | null;
    userId: string | null;
}

export type ILoggerTransport = NonNullable<Options['transport']>;
