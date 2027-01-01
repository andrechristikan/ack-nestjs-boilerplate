import type { Breadcrumb, Event, Log, NodeClient } from '@sentry/nestjs';
import {
    LoggerRedactedValue,
    LoggerSentryRedactMaxDepth,
} from '@common/logger/constants/logger.constant';
import { LoggerUrlUtil } from '@common/logger/utils/logger.url.util';
import { SentryQueueAttemptIntegrationName } from '@common/sentry/constants/sentry.constant';
import type { ISentryIntegration } from '@common/sentry/interfaces/sentry.interface';
import { SentryUtil } from '@common/sentry/utils/sentry.util';

describe('SentryUtil', () => {
    let util: SentryUtil;

    beforeEach(async () => {
        util = new SentryUtil(new LoggerUrlUtil());
    });

    describe('scrubEvent', () => {
        it('keeps the id of the request url, redacts the sensitive query values, and redacts sensitive headers, cookies, and the body', () => {
            const event: Event = {
                transaction: 'GET /api/v1/user/:userId',
                request: {
                    url: 'https://api.example.com/api/v1/user/507f1f77bcf86cd799439011?page=2&token=abc',
                    query_string: 'page=2&token=abc',
                    headers: {
                        authorization: 'Bearer abc',
                        accept: 'application/json',
                    },
                    cookies: { session: 'abc' },
                    data: { password: 'secret', name: 'jane' },
                },
            };

            const result = util.scrubEvent(event);

            expect(result.request).toEqual({
                url: `https://api.example.com/api/v1/user/507f1f77bcf86cd799439011?page=2&token=${LoggerRedactedValue}`,
                query_string: `page=2&token=${LoggerRedactedValue}`,
                headers: {
                    authorization: LoggerRedactedValue,
                    accept: 'application/json',
                },
                cookies: { session: LoggerRedactedValue },
                data: { password: LoggerRedactedValue, name: 'jane' },
            });
        });

        it('keeps a request that carries no url, headers, cookies, query string, or data', () => {
            const event: Event = { request: {} };

            expect(util.scrubEvent(event).request).toEqual({});
        });

        it('redacts a path segment whose param name in the transaction template is sensitive', () => {
            const event: Event = {
                transaction: 'POST /api/v1/reset/:token',
                request: { url: 'https://api.example.com/api/v1/reset/abc123' },
            };

            const result = util.scrubEvent(event);

            expect(result.request?.url).toBe(
                `https://api.example.com/api/v1/reset/${LoggerRedactedValue}`
            );
            expect(result.transaction).toBe('POST /api/v1/reset/:token');
        });

        it('keeps every segment of the request url when the event has no transaction or a non-url one', () => {
            const url = 'https://api.example.com/api/v1/reset/abc123';

            expect(util.scrubEvent({ request: { url } }).request?.url).toBe(
                url
            );
            expect(
                util.scrubEvent({
                    transaction: 'queue.process',
                    request: { url },
                }).request?.url
            ).toBe(url);
        });

        it('redacts the sensitive values of an object query string by key and keeps the rest', () => {
            const event: Event = {
                request: {
                    query_string: { page: '2', 'filter[token]': 'abc' },
                },
            };

            expect(util.scrubEvent(event).request?.query_string).toEqual({
                page: '2',
                'filter[token]': LoggerRedactedValue,
            });
        });

        it('redacts the sensitive values of an array query string by key and keeps the rest', () => {
            const event: Event = {
                request: {
                    query_string: [
                        ['page', '2'],
                        ['token', 'abc'],
                    ],
                },
            };

            expect(util.scrubEvent(event).request?.query_string).toEqual([
                ['page', '2'],
                ['token', LoggerRedactedValue],
            ]);
        });

        it('keeps a transaction name holding a template and leaves an event with no transaction alone', () => {
            const named: Event = { transaction: 'GET /api/v1/user/:userId' };
            const unnamed: Event = {};

            expect(util.scrubEvent(named).transaction).toBe(
                'GET /api/v1/user/:userId'
            );
            expect(util.scrubEvent(unnamed).transaction).toBeUndefined();
        });

        it('keeps every segment of a transaction target that is an absolute url and keeps a name with no url target', () => {
            expect(
                util.scrubEvent({
                    transaction:
                        'GET https://example.com/api/v1/user/507f1f77bcf86cd799439011',
                }).transaction
            ).toBe(
                'GET https://example.com/api/v1/user/507f1f77bcf86cd799439011'
            );
            expect(
                util.scrubEvent({ transaction: 'GET job' }).transaction
            ).toBe('GET job');
            expect(
                util.scrubEvent({ transaction: 'queue.process' }).transaction
            ).toBe('queue.process');
        });

        it('redacts a sensitive query value and drops the fragment of a transaction target', () => {
            expect(
                util.scrubEvent({
                    transaction:
                        'GET /api/v1/user/507f1f77bcf86cd799439011?x=1&token=abc#top',
                }).transaction
            ).toBe(
                `GET /api/v1/user/507f1f77bcf86cd799439011?x=1&token=${LoggerRedactedValue}`
            );
        });

        it('scrubs the trace context data and every breadcrumb', () => {
            const event: Event = {
                contexts: {
                    trace: {
                        trace_id: 'trace',
                        span_id: 'span',
                        data: {
                            url: 'https://example.com/api/v1/user/507f1f77bcf86cd799439011',
                            'http.route': '/api/v1/user/:userId',
                            'url.query': 'page=2&token=abc',
                            'url.fragment': 'top',
                            'http.request.header.authorization': 'Bearer abc',
                            'http.request.body.data': '{"password":"secret"}',
                        },
                    },
                },
                breadcrumbs: [
                    { data: { to: '/api/v1/user/507f1f77bcf86cd799439011' } },
                    { message: 'no data' },
                ],
            };

            const result = util.scrubEvent(event);

            expect(result.contexts?.trace?.data).toEqual({
                url: 'https://example.com/api/v1/user/507f1f77bcf86cd799439011',
                'http.route': '/api/v1/user/:userId',
                'url.query': `page=2&token=${LoggerRedactedValue}`,
                'http.request.header.authorization': LoggerRedactedValue,
                'http.request.body.data': JSON.stringify({
                    password: LoggerRedactedValue,
                }),
            });
            expect(result.breadcrumbs?.[0]?.data).toEqual({
                to: '/api/v1/user/507f1f77bcf86cd799439011',
            });
            expect(result.breadcrumbs?.[1]?.data).toBeUndefined();
        });

        it('redacts a sensitive key at any depth of extra', () => {
            const event: Event = {
                extra: {
                    userId: 'user-1',
                    password: 'secret',
                    nested: { refreshToken: 'abc', keep: 1 },
                    list: [{ apiKey: 'abc' }, 'plain'],
                },
            };

            expect(util.scrubEvent(event).extra).toEqual({
                userId: 'user-1',
                password: LoggerRedactedValue,
                nested: { refreshToken: LoggerRedactedValue, keep: 1 },
                list: [{ apiKey: LoggerRedactedValue }, 'plain'],
            });
        });

        it('redacts a sensitive key of every context', () => {
            const event: Event = {
                contexts: {
                    custom: { token: 'abc', keep: 'value' },
                    absent: undefined,
                    response: { status_code: 500 },
                },
            };

            const result = util.scrubEvent(event);

            expect(result.contexts?.custom).toEqual({
                token: LoggerRedactedValue,
                keep: 'value',
            });
            expect(result.contexts?.response).toEqual({ status_code: 500 });
        });

        it('redacts the client ip of extra and of the request headers and keeps their other keys', () => {
            const event: Event = {
                extra: { ip: '203.0.113.7', userId: 'user-1' },
                request: {
                    headers: {
                        'x-forwarded-for': '203.0.113.7',
                        accept: 'application/json',
                    },
                },
            };

            expect(util.scrubEvent(event)).toEqual({
                extra: { ip: LoggerRedactedValue, userId: 'user-1' },
                request: {
                    headers: {
                        'x-forwarded-for': LoggerRedactedValue,
                        accept: 'application/json',
                    },
                },
            });
        });

        it('replaces a value nested deeper than the redact depth', () => {
            let deep: Record<string, unknown> = { leaf: 'value' };
            for (let level = 0; level < LoggerSentryRedactMaxDepth; level++) {
                deep = { child: deep };
            }
            const event: Event = { extra: { deep } };

            const serialized = JSON.stringify(util.scrubEvent(event).extra);

            expect(serialized).toContain(LoggerRedactedValue);
            expect(serialized).not.toContain('value');
        });

        it('leaves an event with no extra or contexts untouched', () => {
            const event: Event = { message: 'boom' };

            expect(util.scrubEvent(event)).toEqual({ message: 'boom' });
        });
    });

    describe('scrubSpan', () => {
        const baseSpan = {
            trace_id: 'trace',
            span_id: 'span',
            start_timestamp: 1,
            status: 'ok' as const,
            is_segment: true,
        };

        it('keeps the template name and the id, redacts query values, deletes the fragment, and scrubs the header and body attributes', () => {
            const span = {
                ...baseSpan,
                name: 'POST /api/v1/user/:userId',
                attributes: {
                    'http.request.body.data': '{"password":"secret","a":1}',
                    'http.route': '/api/v1/user/:userId',
                    'url.full':
                        'https://example.com/api/v1/user/507f1f77bcf86cd799439011?page=2&token=abc',
                    'url.query': 'page=2&token=abc',
                    'url.fragment': 'top',
                    'http.request.header.authorization': 'Bearer abc',
                    'http.request.header.accept': 'application/json',
                    'http.request.method': 'POST',
                },
            };

            const result = util.scrubSpan(span);

            expect(result.name).toBe('POST /api/v1/user/:userId');
            expect(result.attributes).toEqual({
                'http.request.body.data': JSON.stringify({
                    password: LoggerRedactedValue,
                    a: 1,
                }),
                'http.route': '/api/v1/user/:userId',
                'url.full': `https://example.com/api/v1/user/507f1f77bcf86cd799439011?page=2&token=${LoggerRedactedValue}`,
                'url.query': `page=2&token=${LoggerRedactedValue}`,
                'http.request.header.authorization': LoggerRedactedValue,
                'http.request.header.accept': 'application/json',
                'http.request.method': 'POST',
            });
        });

        it('redacts a path segment whose param name in http.route is sensitive', () => {
            const span = {
                ...baseSpan,
                name: 'POST /api/v1/reset/:token',
                attributes: {
                    'http.route': '/api/v1/reset/:token',
                    'url.path': '/api/v1/reset/abc123',
                },
            };

            expect(util.scrubSpan(span).attributes).toEqual({
                'http.route': '/api/v1/reset/:token',
                'url.path': `/api/v1/reset/${LoggerRedactedValue}`,
            });
        });

        it('redacts the client ip header attributes and keeps the other header attributes', () => {
            const span = {
                ...baseSpan,
                name: 'GET /api/v1/hello',
                attributes: {
                    'http.request.header.x-forwarded-for': ['203.0.113.7'],
                    'http.request.header.forwarded': ['for=203.0.113.7'],
                    'http.request.header.x_real_ip': ['203.0.113.7'],
                    'http.request.header.accept': ['application/json'],
                },
            };

            expect(util.scrubSpan(span).attributes).toEqual({
                'http.request.header.x-forwarded-for': LoggerRedactedValue,
                'http.request.header.forwarded': LoggerRedactedValue,
                'http.request.header.x_real_ip': LoggerRedactedValue,
                'http.request.header.accept': ['application/json'],
            });
        });

        it('keeps a name with no url target and leaves non-string attributes alone', () => {
            const span = {
                ...baseSpan,
                name: 'queue.process',
                attributes: {
                    'http.response.status_code': 200,
                    flags: ['a'],
                    'url.query': 3,
                },
            };

            const result = util.scrubSpan(span);

            expect(result.name).toBe('queue.process');
            expect(result.attributes).toEqual({
                'http.response.status_code': 200,
                flags: ['a'],
                'url.query': 3,
            });
        });
    });

    describe('scrubBreadcrumb', () => {
        it('keeps every segment of a url with no template and redacts its sensitive query values', () => {
            const breadcrumb: Breadcrumb = {
                data: {
                    url: 'https://example.com/api/v1/user/507f1f77bcf86cd799439011?x=1&token=abc#top',
                    'url.query': 'x=1&token=abc',
                },
            };

            expect(util.scrubBreadcrumb(breadcrumb).data).toEqual({
                url: `https://example.com/api/v1/user/507f1f77bcf86cd799439011?x=1&token=${LoggerRedactedValue}`,
                'url.query': `x=1&token=${LoggerRedactedValue}`,
            });
        });

        it('returns a breadcrumb with no data unchanged', () => {
            const breadcrumb: Breadcrumb = { message: 'boom' };

            expect(util.scrubBreadcrumb(breadcrumb)).toEqual({
                message: 'boom',
            });
        });
    });

    describe('scrubLog', () => {
        it('returns a log with no attributes unchanged', () => {
            const log: Log = {
                level: 'info',
                message: 'hello',
            };

            expect(util.scrubLog(log)).toEqual({
                level: 'info',
                message: 'hello',
            });
        });

        it('redacts a sensitive attribute and scrubs a url attribute', () => {
            const log: Log = {
                level: 'error',
                message: 'failed',
                attributes: {
                    password: 'secret',
                    url: 'https://example.com/api/v1/user/507f1f77bcf86cd799439011',
                    'http.request.header.authorization': 'Bearer abc',
                    userId: 'user-1',
                },
            };

            expect(util.scrubLog(log).attributes).toEqual({
                password: LoggerRedactedValue,
                url: 'https://example.com/api/v1/user/507f1f77bcf86cd799439011',
                'http.request.header.authorization': LoggerRedactedValue,
                userId: 'user-1',
            });
        });

        it('redacts the client ip of a nested request attribute and keeps its other keys', () => {
            const log: Log = {
                level: 'info',
                message: 'request completed',
                attributes: {
                    req: {
                        method: 'GET',
                        ip: '203.0.113.7',
                        headers: {
                            'x-forwarded-for': '203.0.113.7',
                            'X-Real-IP': '203.0.113.7',
                            accept: 'application/json',
                        },
                    },
                },
            };

            expect(util.scrubLog(log).attributes).toEqual({
                req: {
                    method: 'GET',
                    ip: LoggerRedactedValue,
                    headers: {
                        'x-forwarded-for': LoggerRedactedValue,
                        'X-Real-IP': LoggerRedactedValue,
                        accept: 'application/json',
                    },
                },
            });
        });
    });

    describe('prependQueueAttempt', () => {
        const dedupe: ISentryIntegration = { name: 'Dedupe' };
        const event: Event = { message: 'boom' };
        const client = {} as NodeClient;

        it('returns the queue attempt integration ahead of the defaults', () => {
            const result = util.prependQueueAttempt([dedupe]);

            expect(result).toEqual([
                expect.objectContaining({
                    name: SentryQueueAttemptIntegrationName,
                }),
                dedupe,
            ]);
        });

        it('returns an integration that drops the event of a queue processor capture', () => {
            const [integration] = util.prependQueueAttempt([]);

            const result = integration?.processEvent?.(
                event,
                { mechanism: { type: 'auto.queue.nestjs.bullmq' } },
                client
            );

            expect(result).toBeNull();
        });

        it('returns an integration that keeps an event with another mechanism type or with none', () => {
            const [integration] = util.prependQueueAttempt([]);

            const otherType = integration?.processEvent?.(
                event,
                { mechanism: { type: 'generic' } },
                client
            );
            const noMechanism = integration?.processEvent?.(event, {}, client);

            expect(otherType).toBe(event);
            expect(noMechanism).toBe(event);
        });
    });

    describe('redactBody', () => {
        it('redacts an object body by key', () => {
            expect(util['redactBody']({ password: 'secret' })).toEqual({
                password: LoggerRedactedValue,
            });
        });

        it('returns an empty string body as given', () => {
            expect(util['redactBody']('   ')).toBe('   ');
        });

        it('redacts a JSON object or array string by key', () => {
            expect(util['redactBody']('{"token":"abc","a":1}')).toBe(
                JSON.stringify({ token: LoggerRedactedValue, a: 1 })
            );
            expect(util['redactBody']('[{"secret":"abc"}]')).toBe(
                JSON.stringify([{ secret: LoggerRedactedValue }])
            );
        });

        it('redacts a string that starts like JSON but does not parse', () => {
            expect(util['redactBody']('{broken')).toBe(LoggerRedactedValue);
        });

        it('redacts a sensitive key of a form body, including a bracketed one', () => {
            expect(
                util['redactBody']('name=jane&user[password]=secret&a=b%20c')
            ).toBe(
                `name=jane&user%5Bpassword%5D=${LoggerRedactedValue}&a=b%20c`
            );
        });

        it('redacts a string that is neither JSON nor a form body', () => {
            expect(util['redactBody']('free text body')).toBe(
                LoggerRedactedValue
            );
        });
    });

    describe('isSensitiveHeaderAttribute', () => {
        it('flags a sensitive header attribute written with underscores', () => {
            expect(
                util['isSensitiveHeaderAttribute'](
                    'http.response.header.x_api_key'
                )
            ).toBe(true);
        });

        it('passes a non-sensitive header attribute and a key with no header prefix', () => {
            expect(
                util['isSensitiveHeaderAttribute']('http.request.header.accept')
            ).toBe(false);
            expect(util['isSensitiveHeaderAttribute']('url.path')).toBe(false);
        });
    });

    describe('redactValue', () => {
        it('returns a primitive and null as given', () => {
            expect(util['redactValue'](null, 0)).toBeNull();
            expect(util['redactValue']('text', 0)).toBe('text');
            expect(util['redactValue'](3, 0)).toBe(3);
        });
    });
});
