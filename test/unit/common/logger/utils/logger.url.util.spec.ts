import { LoggerRedactedValue } from '@common/logger/constants/logger.constant';
import { LoggerUrlUtil } from '@common/logger/utils/logger.url.util';

describe('LoggerUrlUtil', () => {
    let util: LoggerUrlUtil;

    beforeEach(() => {
        util = new LoggerUrlUtil();
    });

    describe('redactUrl', () => {
        const id = '507f1f77bcf86cd799439011';

        it('keeps the id segment and a plain query pair, redacts sensitive values, and drops the fragment', () => {
            const result = util.redactUrl(
                `/api/v1/user/${id}?page=2&token=abc&filter[token]=x#frag`,
                '/api/v1/user/:userId'
            );

            expect(result).toBe(
                `/api/v1/user/${id}?page=2&token=${LoggerRedactedValue}&filter[token]=${LoggerRedactedValue}`
            );
        });

        it('redacts S3 signed transfer credentials in query strings', () => {
            const result = util.redactUrl(
                'https://ack-private.s3.us-east-1.amazonaws.com/users/photo.png?X-Amz-Signature=signed&X-Amz-Credential=identity&X-Amz-Security-Token=session',
                null
            );
            expect(result).toBe(
                `https://ack-private.s3.us-east-1.amazonaws.com/users/photo.png?X-Amz-Signature=${LoggerRedactedValue}&X-Amz-Credential=${LoggerRedactedValue}&X-Amz-Security-Token=${LoggerRedactedValue}`
            );
        });

        it('redacts the signature of a local signed transfer link in the query string', () => {
            const result = util.redactUrl(
                '/api/storage/upload?key=photo.png&expires=1788000000&signature=secret',
                null
            );
            expect(result).toBe(
                `/api/storage/upload?key=photo.png&expires=1788000000&signature=${LoggerRedactedValue}`
            );
        });

        it('redacts a path segment whose template param name is sensitive', () => {
            const result = util.redactUrl(
                '/api/v1/reset/abc123',
                '/api/v1/reset/:token'
            );

            expect(result).toBe(`/api/v1/reset/${LoggerRedactedValue}`);
        });

        it('reads the param name through a regex suffix, case-insensitively', () => {
            const result = util.redactUrl('/a/abc/b', '/a/:Token(\\w+)/b');

            expect(result).toBe(`/a/${LoggerRedactedValue}/b`);
        });

        it('keeps every segment when no template is given', () => {
            expect(util.redactUrl('/api/v1/reset/abc123', null)).toBe(
                '/api/v1/reset/abc123'
            );
        });

        it('keeps every segment when the template has a different segment count', () => {
            const result = util.redactUrl(
                '/api/v1/reset/abc123/extra',
                '/api/v1/reset/:token'
            );

            expect(result).toBe('/api/v1/reset/abc123/extra');
        });

        it('redacts a sensitive path param when the path ends with a trailing slash', () => {
            const result = util.redactUrl(
                '/api/v1/session/revoke/abc123/?page=2',
                '/api/v1/session/revoke/:sessionId'
            );

            expect(result).toBe(
                `/api/v1/session/revoke/${LoggerRedactedValue}/?page=2`
            );
        });

        it('keeps the origin of an absolute url and redacts its path by template', () => {
            const result = util.redactUrl(
                'https://host.com/api/v1/reset/abc123?x=1',
                '/api/v1/reset/:token'
            );

            expect(result).toBe(
                `https://host.com/api/v1/reset/${LoggerRedactedValue}?x=1`
            );
        });

        it('returns the path alone for a url with a fragment and no query', () => {
            expect(util.redactUrl('/a/b#top', null)).toBe('/a/b');
        });
    });

    describe('isSensitiveFormKey', () => {
        it('matches a sensitive key case-insensitively', () => {
            expect(util.isSensitiveFormKey('Token')).toBe(true);
        });

        it('matches a bracketed or dotted key by any segment', () => {
            expect(util.isSensitiveFormKey('filter[token]')).toBe(true);
            expect(util.isSensitiveFormKey('filter.token')).toBe(true);
        });

        it('returns false for a key with no sensitive segment', () => {
            expect(util.isSensitiveFormKey('filter[page]')).toBe(false);
        });
    });

    describe('redactQuery', () => {
        it('keeps the key order and redacts a sensitive key case-insensitively', () => {
            expect(util.redactQuery('b=1&Token=abc&a=2')).toBe(
                `b=1&Token=${LoggerRedactedValue}&a=2`
            );
        });

        it('redacts a bracketed, encoded-bracket, or dotted key by any segment', () => {
            const encodedKey = encodeURIComponent('filter[token]');

            expect(
                util.redactQuery(`${encodedKey}=x&user[password]=y&a.secret=z`)
            ).toBe(
                `${encodedKey}=${LoggerRedactedValue}&user[password]=${LoggerRedactedValue}&a.secret=${LoggerRedactedValue}`
            );
        });

        it('keeps a pair with no value and a pair with an empty key', () => {
            expect(util.redactQuery('flag&=x&page=2')).toBe('flag&=x&page=2');
        });

        it('redacts a sensitive key behind a leading question mark', () => {
            expect(util.redactQuery('?token=abc')).toBe(
                `?token=${LoggerRedactedValue}`
            );
        });
    });

    describe('matchesPatterns', () => {
        it('returns false when the url is empty', () => {
            expect(util.matchesPatterns('', ['/a'])).toBe(false);
        });

        it('returns false when no patterns are given', () => {
            expect(util.matchesPatterns('/a', [])).toBe(false);
        });

        it('falls back to a manual path split when the url is not a valid URL', () => {
            expect(util.matchesPatterns('/a/b?x=1#f', ['/a/b'])).toBe(true);
        });

        it('matches an exact path parsed from a full URL', () => {
            expect(util.matchesPatterns('https://host.com/a/b', ['/a/b'])).toBe(
                true
            );
        });

        it('skips a falsy pattern in the list', () => {
            expect(util.matchesPatterns('https://host.com/a', ['', '/a'])).toBe(
                true
            );
        });

        it('returns false when the pattern carries no wildcard and does not match exactly', () => {
            expect(util.matchesPatterns('https://host.com/a', ['/b'])).toBe(
                false
            );
        });

        it('matches any path against a bare wildcard', () => {
            expect(util.matchesPatterns('https://host.com/a/b', ['*'])).toBe(
                true
            );
        });

        it('matches every path under a trailing-slash wildcard prefix', () => {
            expect(util.matchesPatterns('https://host.com/a/b', ['/a/*'])).toBe(
                true
            );
        });

        it('does not match the bare base path for a trailing-slash wildcard prefix', () => {
            expect(util.matchesPatterns('https://host.com/a', ['/a/*'])).toBe(
                false
            );
        });

        it('does not match a sibling path for a trailing-slash wildcard prefix', () => {
            expect(util.matchesPatterns('https://host.com/ab', ['/a/*'])).toBe(
                false
            );
        });

        it('matches a wildcard prefix with no trailing slash against the exact base', () => {
            expect(
                util.matchesPatterns('https://host.com/api', ['/api*'])
            ).toBe(true);
        });

        it('matches a wildcard prefix with no trailing slash against a nested path', () => {
            expect(
                util.matchesPatterns('https://host.com/api/v1', ['/api*'])
            ).toBe(true);
        });

        it('does not match a wildcard prefix against an unrelated sibling path', () => {
            expect(
                util.matchesPatterns('https://host.com/apix', ['/api*'])
            ).toBe(false);
        });

        it('matches a glob pattern with a leading and trailing segment', () => {
            expect(
                util.matchesPatterns('https://host.com/api/user/1/profile', [
                    '/api/*/profile',
                ])
            ).toBe(true);
        });

        it('rejects a glob pattern shorter than the head and tail combined', () => {
            expect(
                util.matchesPatterns('https://host.com/ap', ['/api/*/profile'])
            ).toBe(false);
        });

        it('rejects a glob pattern whose path does not start with the head', () => {
            expect(
                util.matchesPatterns('https://host.com/other/user/1/profile', [
                    '/api/*/profile',
                ])
            ).toBe(false);
        });

        it('rejects a glob pattern whose path does not end with the tail', () => {
            expect(
                util.matchesPatterns('https://host.com/api/user/1/other', [
                    '/api/*/profile',
                ])
            ).toBe(false);
        });

        it('matches every middle segment of a multi-wildcard glob in order', () => {
            expect(
                util.matchesPatterns('https://host.com/abcd', ['/a*b*c*d'])
            ).toBe(true);
        });

        it('rejects a multi-wildcard glob whose middle segments appear out of order', () => {
            expect(
                util.matchesPatterns('https://host.com/acxbd', ['/a*b*c*d'])
            ).toBe(false);
        });

        it('rejects a multi-wildcard glob whose middle segment only fits inside the tail', () => {
            expect(
                util.matchesPatterns('https://host.com/aXzz', ['/a*z*zz'])
            ).toBe(false);
        });
    });

    describe('matchesGlob', () => {
        it('returns false when the path is shorter than the head and tail combined', () => {
            expect(util['matchesGlob']('/ap', '/api/*/profile')).toBe(false);
        });

        it('returns false when the path does not start with the head', () => {
            expect(
                util['matchesGlob']('/other/user/1/profile', '/api/*/profile')
            ).toBe(false);
        });

        it('returns false when the path does not end with the tail', () => {
            expect(
                util['matchesGlob']('/api/user/1/other', '/api/*/profile')
            ).toBe(false);
        });

        it('returns true for a single wildcard segment matched in between', () => {
            expect(
                util['matchesGlob']('/api/user/1/profile', '/api/*/profile')
            ).toBe(true);
        });

        it('matches every middle segment of a multi-wildcard glob in order', () => {
            expect(util['matchesGlob']('/abcd', '/a*b*c*d')).toBe(true);
        });

        it('rejects a multi-wildcard glob whose middle segments appear out of order', () => {
            expect(util['matchesGlob']('/13924', '/1*2*3*4')).toBe(false);
        });

        it('rejects a multi-wildcard glob whose middle segment only fits inside the tail', () => {
            expect(util['matchesGlob']('/aXzz', '/a*z*zz')).toBe(false);
        });
    });
});
