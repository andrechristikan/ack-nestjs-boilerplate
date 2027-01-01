import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { Response } from 'express';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { LoggerUtil } from '@common/logger/utils/logger.util';
import { LoggerUrlUtil } from '@common/logger/utils/logger.url.util';
import { EnumLoggerSeverity } from '@common/logger/enums/logger.enum';
import { LoggerRedactedValue } from '@common/logger/constants/logger.constant';
import type { IRequestApp } from '@common/request/interfaces/request.interface';
import { EnumRequestHeader } from '@common/request/enums/request.enum';
import { EnumResponseHeader } from '@common/response/enums/response.enum';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';

describe('LoggerUtil', () => {
    const redactMaxDepth = 5;
    const redactMaxArrayLength = 10;
    const baseRequest = {
        id: 'req-1',
        method: 'GET',
        url: '/api/public/hello',
        originalUrl: '/api/public/hello',
        baseUrl: '',
        route: undefined,
        ip: '1.2.3.4',
        socket: {},
        params: {},
        query: {},
        headers: {},
    };

    let util: LoggerUtil;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                LoggerUtil,
                LoggerUrlUtil,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        'logger.redactMaxDepth': redactMaxDepth,
                        'logger.redactMaxArrayLength': redactMaxArrayLength,
                    }),
                },
            ],
        }).compile();

        util = module.get(LoggerUtil);
    });

    describe('sanitizeMessage', () => {
        it('strips ansi codes, control characters and collapses whitespace', () => {
            const message =
                '\u001b[31mHello\u001b[0m ~ World → Foo\n42 answer line\n  extra   space ';

            const result = util.sanitizeMessage(message);

            expect(result).toBe('Hello World Foo answer line extra space');
        });

        it('returns a non-string value unchanged', () => {
            expect(util.sanitizeMessage(42)).toBe(42);
        });
    });

    describe('redactValue', () => {
        it('redacts sensitive fields at any depth', () => {
            const result = util.redactValue({
                user: { password: 'secret', name: 'ok' },
            });

            expect(result).toEqual({
                user: { password: LoggerRedactedValue, name: 'ok' },
            });
        });

        it('redacts backupCodes, otpauthUrl and passkeyChallengeToken at any depth', () => {
            const result = util.redactValue({
                body: {
                    backupCodes: ['AAAA', 'BBBB'],
                    totp: {
                        otpauthUrl: 'otpauth://totp/app?secret=abc',
                        name: 'ok',
                    },
                },
                passkeyChallengeToken: 'raw-token',
            });

            expect(result).toEqual({
                body: {
                    backupCodes: LoggerRedactedValue,
                    totp: { otpauthUrl: LoggerRedactedValue, name: 'ok' },
                },
                passkeyChallengeToken: LoggerRedactedValue,
            });
        });

        it('returns a Date as its ISO string', () => {
            const result = util.redactValue({
                at: new Date('2026-01-01T00:00:00.000Z'),
            });

            expect(result).toStrictEqual({ at: '2026-01-01T00:00:00.000Z' });
        });

        it('returns a RegExp and a bigint as their string', () => {
            const result = util.redactValue({ pattern: /abc/g, big: 10n });

            expect(result).toStrictEqual({ pattern: '/abc/g', big: '10' });
        });

        it('drops an undefined, function, or symbol object key', () => {
            const result = util.redactValue({
                kept: 1,
                missing: undefined,
                handler: vi.fn(),
                tag: Symbol('tag'),
            });

            expect(result).toStrictEqual({ kept: 1 });
        });

        it('writes null for an undefined, function, or symbol array item', () => {
            const result = util.redactValue([
                1,
                undefined,
                vi.fn(),
                Symbol('tag'),
            ]);

            expect(result).toStrictEqual([1, null, null, null]);
        });
    });

    describe('serializeRequest', () => {
        it('writes null for a missing user agent and content type', () => {
            const request = {
                ...baseRequest,
                headers: {},
            } as unknown as IRequestApp;

            const result = util.serializeRequest(request);

            expect(result.userAgent).toBeNull();
            expect(result.contentType).toBeNull();
        });

        it('shapes the request with a referer under the rule and no route, url, query, or params', () => {
            const request = {
                ...baseRequest,
                id: 'req-3',
                method: 'POST',
                baseUrl: '/api',
                route: { path: '/user/:userId' },
                originalUrl:
                    '/api/user/507f1f77bcf86cd799439011?page=2&token=abc#top',
                headers: {
                    [EnumRequestHeader.referer]:
                        'https://host.com/api/user/507f1f77bcf86cd799439011?token=abc#top',
                    [EnumRequestHeader.userAgent]: 'agent',
                    [EnumRequestHeader.contentType]: 'application/json',
                },
                query: { page: '2', token: 'abc' },
                params: { userId: '507f1f77bcf86cd799439011' },
            } as unknown as IRequestApp;

            const result = util.serializeRequest(request);

            expect(result).not.toHaveProperty('id');
            expect(result).not.toHaveProperty('user');
            expect(result).not.toHaveProperty('route');
            expect(result).not.toHaveProperty('url');
            expect(result).not.toHaveProperty('query');
            expect(result).not.toHaveProperty('params');
            expect(result).toMatchObject({
                method: 'POST',
                userAgent: 'agent',
                contentType: 'application/json',
                referer: `https://host.com/api/user/507f1f77bcf86cd799439011?token=${LoggerRedactedValue}`,
                ip: '1.2.3.4',
            });
        });

        it('sets the referer to null when the header is absent', () => {
            const request = {
                ...baseRequest,
                headers: {},
            } as unknown as IRequestApp;

            const result = util.serializeRequest(request);

            expect(result.referer).toBeNull();
        });

        it('redacts the x-anonymous-id header', () => {
            const request = {
                ...baseRequest,
                headers: { [EnumRequestHeader.anonymousId]: 'anon-user-1' },
            } as unknown as IRequestApp;

            const result = util.serializeRequest(request);

            expect(result.headers).toEqual({
                [EnumRequestHeader.anonymousId]: LoggerRedactedValue,
            });
        });
    });

    describe('serializeRequestTarget', () => {
        it('returns the route template and the url under the rule', () => {
            const request = {
                ...baseRequest,
                baseUrl: '/api',
                route: { path: '/user/:userId' },
                originalUrl:
                    '/api/user/507f1f77bcf86cd799439011?page=2&token=abc#top',
            } as unknown as IRequestApp;

            const result = util.serializeRequestTarget(request);

            expect(result).toEqual({
                route: '/api/user/:userId',
                url: `/api/user/507f1f77bcf86cd799439011?page=2&token=${LoggerRedactedValue}`,
            });
        });

        it('redacts a sensitive path param of the url by the route template', () => {
            const request = {
                ...baseRequest,
                baseUrl: '/api',
                route: { path: '/reset/:token' },
                originalUrl: '/api/reset/abc123',
            } as unknown as IRequestApp;

            const result = util.serializeRequestTarget(request);

            expect(result.route).toBe('/api/reset/:token');
            expect(result.url).toBe(`/api/reset/${LoggerRedactedValue}`);
        });

        it('returns the unmatched path as the route and keeps every segment of the url', () => {
            const request = {
                ...baseRequest,
                route: undefined,
                originalUrl: '/api/user/507f1f77bcf86cd799439011?page=2#top',
            } as unknown as IRequestApp;

            const result = util.serializeRequestTarget(request);

            expect(result.route).toBe('/api/user/507f1f77bcf86cd799439011');
            expect(result.url).toBe(
                '/api/user/507f1f77bcf86cd799439011?page=2'
            );
        });

        it('returns the original path as the route when the matched route is a wildcard', () => {
            const request = {
                ...baseRequest,
                baseUrl: '/api',
                route: { path: '*path' },
                originalUrl: '/api/v1/nope/507f1f77bcf86cd799439011?page=2',
            } as unknown as IRequestApp;

            const result = util.serializeRequestTarget(request);

            expect(result.route).toBe('/api/v1/nope/507f1f77bcf86cd799439011');
            expect(result.url).toBe(
                '/api/v1/nope/507f1f77bcf86cd799439011?page=2'
            );
        });

        it('falls back to request.url when originalUrl is absent', () => {
            const request = {
                ...baseRequest,
                route: undefined,
                originalUrl: undefined,
                url: '/api/user/507f1f77bcf86cd799439011',
            } as unknown as IRequestApp;

            const result = util.serializeRequestTarget(request);

            expect(result.route).toBe('/api/user/507f1f77bcf86cd799439011');
            expect(result.url).toBe('/api/user/507f1f77bcf86cd799439011');
        });
    });

    describe('serializeResponse', () => {
        it('writes null for an unset content length and response time', () => {
            const response: MockProxy<Response> = mock<Response>();
            response.statusCode = 204;
            response.getHeaders.mockReturnValue({});
            response.getHeader.mockReturnValue(undefined);

            const result = util.serializeResponse(response);

            expect(result.contentLength).toBeNull();
            expect(result.responseTime).toBeNull();
        });

        it('shapes the response headers and metadata', () => {
            const response: MockProxy<Response> = mock<Response>();
            response.statusCode = 201;
            response.getHeaders.mockReturnValue({
                [EnumResponseHeader.contentLength]: '10',
                [EnumRequestHeader.authorization]: 'secret',
            });
            response.getHeader.mockImplementation((name: string) =>
                name === EnumResponseHeader.contentLength
                    ? '10'
                    : name === EnumResponseHeader.responseTime
                      ? '5ms'
                      : undefined
            );

            const result = util.serializeResponse(response);

            expect(result).toEqual({
                httpCode: 201,
                contentLength: '10',
                responseTime: '5ms',
                headers: {
                    [EnumResponseHeader.contentLength]: '10',
                    [EnumRequestHeader.authorization]: LoggerRedactedValue,
                },
            });
        });
    });

    describe('serializeError', () => {
        it('shapes a plain error and leaves out the fields it does not carry', () => {
            const error = new Error('boom');

            const result = util.serializeError(error);

            expect(result).toMatchObject({
                type: 'Error',
                message: 'boom',
                stack: error.stack,
            });
            expect(result).not.toHaveProperty('httpStatus');
            expect(result).not.toHaveProperty('statusCode');
            expect(result).not.toHaveProperty('errorCode');
            expect(result).not.toHaveProperty('code');
        });

        it('reads the status as httpStatus and the own code as errorCode', () => {
            const error = Object.assign(new Error('boom'), {
                status: 500,
                code: 'P2002',
            });

            const result = util.serializeError(error);

            expect(result).toMatchObject({
                httpStatus: 500,
                errorCode: 'P2002',
            });
            expect(result).not.toHaveProperty('statusCode');
            expect(result).not.toHaveProperty('code');
        });

        it('reads the HTTP status and the five-digit code of an AppBaseException', () => {
            const error = new AppUnknownException(new Error('x'));

            const result = util.serializeError(error);

            expect(result).toMatchObject({
                type: 'AppUnknownException',
                httpStatus: 500,
                statusCode: 50000,
            });
            expect(result).not.toHaveProperty('errorCode');
        });

        it('reads the own code of a foreign cause as errorCode without a statusCode', () => {
            const cause = Object.assign(new Error('db'), { code: 'P2002' });
            const error = new AppUnknownException(cause);

            const result = util.serializeError(error);

            expect(result.cause).toMatchObject({
                type: 'Error',
                errorCode: 'P2002',
            });
            expect(result.cause).not.toHaveProperty('statusCode');
            expect(result.cause).not.toHaveProperty('code');
        });

        it('falls back to the response statusCode as httpStatus when no status is present', () => {
            const error = Object.assign(new Error('boom'), {
                response: { statusCode: 502 },
            });

            const result = util.serializeError(error);

            expect(result).toMatchObject({ httpStatus: 502 });
            expect(result).not.toHaveProperty('statusCode');
        });

        it('prefers the status over the response statusCode as httpStatus', () => {
            const error = Object.assign(new Error('boom'), {
                status: 500,
                response: { statusCode: 502 },
            });

            const result = util.serializeError(error);

            expect(result).toMatchObject({ httpStatus: 500 });
        });

        it('puts httpStatus and statusCode before stack for an AppBaseException', () => {
            const error = new AppUnknownException(new Error('x'));

            const keys = Object.keys(util.serializeError(error));

            expect(keys.indexOf('httpStatus')).toBeGreaterThan(-1);
            expect(keys.indexOf('statusCode')).toBeGreaterThan(-1);
            expect(keys.indexOf('httpStatus')).toBeLessThan(
                keys.indexOf('stack')
            );
            expect(keys.indexOf('statusCode')).toBeLessThan(
                keys.indexOf('stack')
            );
        });

        it('replaces the stack with the response _error for an HttpException carrying one', () => {
            const error = new HttpException(
                { message: 'bad', _error: 'cause detail' },
                400
            );

            const result = util.serializeError(error);

            expect(result.stack).toBe('cause detail');
        });

        it('keeps the default stack for an HttpException with no _error', () => {
            const error = new HttpException('bad', 400);

            const result = util.serializeError(error);

            expect(result.stack).toBe(error.stack);
        });

        it('serializes an Error cause recursively', () => {
            const root = new Error('root');
            const error = new Error('outer', { cause: root });

            const result = util.serializeError(error);

            expect(result.cause).toMatchObject({
                type: 'Error',
                message: 'root',
            });
        });

        it('redacts a non-Error cause', () => {
            const error = new Error('outer', {
                cause: { password: 'secret' },
            });

            const result = util.serializeError(error);

            expect(result.cause).toEqual(
                util.redactValue({ password: 'secret' })
            );
        });

        it('stops at logger.redactMaxDepth', () => {
            const error = new Error('loop');
            error.cause = error;

            const result = util.serializeError(error);

            let depth = 0;
            let current: Record<string, unknown> = { ...result };
            while (current.cause) {
                current = current.cause as Record<string, unknown>;
                depth += 1;
            }
            expect(depth).toBe(redactMaxDepth);
        });
    });

    describe('mapLevelToSeverity', () => {
        it('maps 60 and above to critical', () => {
            expect(util.mapLevelToSeverity(60)).toBe(
                EnumLoggerSeverity.critical.toUpperCase()
            );
        });

        it('maps 50 to error', () => {
            expect(util.mapLevelToSeverity(50)).toBe(
                EnumLoggerSeverity.error.toUpperCase()
            );
        });

        it('maps 40 to warning', () => {
            expect(util.mapLevelToSeverity(40)).toBe(
                EnumLoggerSeverity.warning.toUpperCase()
            );
        });

        it('maps 30 to info', () => {
            expect(util.mapLevelToSeverity(30)).toBe(
                EnumLoggerSeverity.info.toUpperCase()
            );
        });

        it('maps 20 to debug', () => {
            expect(util.mapLevelToSeverity(20)).toBe(
                EnumLoggerSeverity.debug.toUpperCase()
            );
        });

        it('maps below 20 to trace', () => {
            expect(util.mapLevelToSeverity(10)).toBe(
                EnumLoggerSeverity.trace.toUpperCase()
            );
        });
    });

    describe('redactNested', () => {
        it('returns a falsy value unchanged', () => {
            expect(util['redactNested'](null, 0)).toBeNull();
        });

        it('returns a non-object value unchanged', () => {
            expect(util['redactNested']('plain', 0)).toBe('plain');
        });

        it('returns a Date instance as its ISO string', () => {
            const date = new Date('2026-01-01T00:00:00.000Z');

            expect(util['redactNested'](date, 0)).toBe(
                '2026-01-01T00:00:00.000Z'
            );
        });

        it('returns a RegExp instance as its string', () => {
            expect(util['redactNested'](/abc/, 0)).toBe('/abc/');
        });

        it('returns a bigint as its string', () => {
            expect(util['redactNested'](10n, 0)).toBe('10');
        });

        it('returns null for an undefined, function, or symbol value', () => {
            expect(util['redactNested'](undefined, 0)).toBeNull();
            expect(util['redactNested'](vi.fn(), 0)).toBeNull();
            expect(util['redactNested'](Symbol('tag'), 0)).toBeNull();
        });

        it('replaces a value whole once the max depth is reached', () => {
            expect(util['redactNested']({ a: 1 }, redactMaxDepth)).toBe(
                LoggerRedactedValue
            );
        });

        it('replaces a Buffer with a marker', () => {
            expect(util['redactNested'](Buffer.from('x'), 0)).toEqual({
                buffer: '[BUFFER]',
            });
        });

        it('recurses through an array within the length cap', () => {
            expect(util['redactNested']([1, 2, 3], 0)).toEqual([1, 2, 3]);
        });

        it('truncates an array past the length cap with a marker', () => {
            const input = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

            const result = util['redactNested'](input, 0) as unknown[];

            expect(result).toHaveLength(redactMaxArrayLength + 1);
            expect(result.slice(0, redactMaxArrayLength)).toEqual(
                input.slice(0, redactMaxArrayLength)
            );
            expect(result[redactMaxArrayLength]).toEqual({
                truncated: `...[TRUNCATED] - total length ${input.length}`,
            });
        });

        it('redacts a sensitive key at any casing regardless of value shape', () => {
            const result = util['redactNested'](
                { Password: { nested: 'value' } },
                0
            );

            expect(result).toEqual({ Password: LoggerRedactedValue });
        });

        it('recurses into a non-sensitive object-valued key', () => {
            const result = util['redactNested']({ meta: { a: 1 } }, 0);

            expect(result).toEqual({ meta: { a: 1 } });
        });

        it('sanitizes a non-sensitive primitive-valued key', () => {
            const result = util['redactNested'](
                { msg: '  padded   text  ' },
                0
            );

            expect(result).toEqual({ msg: 'padded text' });
        });
    });

    describe('extractClientIp', () => {
        it('returns request.ip when present', () => {
            const request = {
                ...baseRequest,
                ip: '9.9.9.9',
            } as unknown as IRequestApp;

            expect(util['extractClientIp'](request)).toBe('9.9.9.9');
        });

        it('falls back to the socket remote address', () => {
            const request = {
                ...baseRequest,
                ip: undefined,
                socket: { remoteAddress: '8.8.8.8' },
            } as unknown as IRequestApp;

            expect(util['extractClientIp'](request)).toBe('8.8.8.8');
        });

        it('ignores x-forwarded-for and x-real-ip, which a client can spoof', () => {
            const request = {
                ...baseRequest,
                ip: undefined,
                socket: {},
                headers: {
                    'x-forwarded-for': '5.5.5.5, 6.6.6.6',
                    'x-real-ip': '7.7.7.7',
                },
            } as unknown as IRequestApp;

            expect(util['extractClientIp'](request)).toBe('unknown');
        });

        it('returns unknown when headers carry no address', () => {
            const request = {
                ...baseRequest,
                ip: undefined,
                socket: {},
                headers: {},
            } as unknown as IRequestApp;

            expect(util['extractClientIp'](request)).toBe('unknown');
        });

        it('returns unknown when there are no headers at all', () => {
            const request = {
                ...baseRequest,
                ip: undefined,
                socket: {},
                headers: undefined,
            } as unknown as IRequestApp;

            expect(util['extractClientIp'](request)).toBe('unknown');
        });
    });

    describe('matchRoute', () => {
        it('joins the base url and the matched route path', () => {
            const request = {
                ...baseRequest,
                baseUrl: '/api',
                route: { path: '/user/:id' },
            } as unknown as IRequestApp;

            expect(util['matchRoute'](request)).toBe('/api/user/:id');
        });

        it('returns null when no route matched', () => {
            const request = {
                ...baseRequest,
                route: undefined,
            } as unknown as IRequestApp;

            expect(util['matchRoute'](request)).toBeNull();
        });

        it('returns null when the route path holds a wildcard', () => {
            const request = {
                ...baseRequest,
                baseUrl: '/api',
                route: { path: '*path' },
            } as unknown as IRequestApp;

            expect(util['matchRoute'](request)).toBeNull();
        });

        it('returns null when the route path is not a string', () => {
            const request = {
                ...baseRequest,
                route: { path: /user/ },
            } as unknown as IRequestApp;

            expect(util['matchRoute'](request)).toBeNull();
        });
    });
});
