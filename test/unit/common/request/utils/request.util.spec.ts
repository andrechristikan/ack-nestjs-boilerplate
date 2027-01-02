import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { Request } from 'express';
import geoIp from 'geoip-lite';
import { RequestUtil } from '@common/request/utils/request.util';
import type { UserAgent } from '@generated/prisma-client/client';

vi.mock('geoip-lite', () => ({
    default: { lookup: vi.fn() },
}));

describe('RequestUtil', () => {
    let util: RequestUtil;

    const emptyUserAgent: UserAgent = {
        ua: null,
        browser: null,
        device: null,
        engine: null,
        os: null,
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [RequestUtil],
        }).compile();

        util = module.get(RequestUtil);
    });

    describe('parseUserAgent', () => {
        it('names the Windows version of an Edge header', () => {
            const ua =
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0';

            const parsed = util.parseUserAgent(ua);

            expect(parsed).toEqual({
                ua,
                browser: { name: 'Microsoft Edge', version: '143.0.0.0' },
                device: { type: 'desktop', vendor: null, model: null },
                engine: { name: 'Blink' },
                os: { name: 'Windows', version: '10' },
            });
        });

        it('names the device of a Safari on iPhone header', () => {
            const ua =
                'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

            const parsed = util.parseUserAgent(ua);

            expect(parsed).toEqual({
                ua,
                browser: { name: 'Safari', version: '18.2' },
                device: { type: 'mobile', vendor: 'Apple', model: 'iPhone' },
                engine: { name: 'WebKit' },
                os: { name: 'iOS', version: '18.2' },
            });
        });

        it('keeps a browser with no version of an Instagram header', () => {
            const ua =
                'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0';

            const parsed = util.parseUserAgent(ua);

            expect(parsed).toEqual({
                ua,
                browser: { name: 'Safari', version: null },
                device: { type: 'mobile', vendor: 'Apple', model: 'iPhone' },
                engine: { name: 'WebKit' },
                os: { name: 'iOS', version: '17.5' },
            });
        });

        it('keeps the header and nulls every group of an unknown client', () => {
            const parsed = util.parseUserAgent('PostmanRuntime/7.43.0');

            expect(parsed).toEqual({
                ...emptyUserAgent,
                ua: 'PostmanRuntime/7.43.0',
            });
        });

        it.each([null, ''])('nulls every field of the header %j', raw => {
            const parsed = util.parseUserAgent(raw);

            expect(parsed).toEqual(emptyUserAgent);
        });
    });

    describe('buildRequestLog', () => {
        it('resolves geo-location when the client IP is found and geoip has a match', () => {
            (geoIp.lookup as ReturnType<typeof vi.fn>).mockReturnValue({
                ll: [37.77, -122.41],
                country: 'US',
                region: 'CA',
                city: 'San Francisco',
            });
            const req = {
                headers: { 'user-agent': 'ua' },
                ip: '203.0.113.5',
                socket: {},
            } as unknown as Request;

            const log = util.buildRequestLog(req);

            expect(geoIp.lookup).toHaveBeenCalledWith('203.0.113.5');
            expect(log.ipAddress).toBe('203.0.113.5');
            expect(log.geoLocation).toEqual({
                latitude: 37.77,
                longitude: -122.41,
                country: 'US',
                region: 'CA',
                city: 'San Francisco',
            });
            expect(log.userAgent).toEqual({ ...emptyUserAgent, ua: 'ua' });
        });

        it('leaves geo-location null when geoip has no match for the resolved IP', () => {
            (geoIp.lookup as ReturnType<typeof vi.fn>).mockReturnValue(null);
            const req = {
                headers: {},
                ip: '203.0.113.5',
                socket: {},
            } as unknown as Request;

            const log = util.buildRequestLog(req);

            expect(log.geoLocation).toBeNull();
        });

        it('leaves geo-location null and skips the lookup when no client IP resolves', () => {
            const req = {
                headers: {},
                socket: {},
            } as unknown as Request;

            const log = util.buildRequestLog(req);

            expect(geoIp.lookup).not.toHaveBeenCalled();
            expect(log.ipAddress).toBeNull();
            expect(log.geoLocation).toBeNull();
        });
    });

    describe('getClientIp', () => {
        it('returns req.ip and ignores a spoofed X-Forwarded-For header', () => {
            const req = {
                ip: '203.0.113.5',
                headers: { 'x-forwarded-for': '198.51.100.9' },
                socket: { remoteAddress: '10.0.0.1' },
            } as unknown as Request;

            expect(util.getClientIp(req)).toBe('203.0.113.5');
        });

        it('falls back to the socket address when req.ip is unset', () => {
            const req = {
                headers: {},
                socket: { remoteAddress: '10.0.0.1' },
            } as unknown as Request;

            expect(util.getClientIp(req)).toBe('10.0.0.1');
        });

        it('returns an empty string when neither source resolves', () => {
            const req = { headers: {}, socket: {} } as unknown as Request;

            expect(util.getClientIp(req)).toBe('');
        });
    });

    describe('groupOrNull', () => {
        it('returns the group when at least one value is not null', () => {
            const group = { a: 'x', b: null };

            expect(util['groupOrNull'](group, ['x', null])).toBe(group);
        });

        it('returns null when every value is null', () => {
            const group = { a: null, b: null };

            expect(util['groupOrNull'](group, [null, null])).toBeNull();
        });
    });

    describe('textOrNull', () => {
        it('returns a non-empty value', () => {
            expect(util['textOrNull']('18.2')).toBe('18.2');
        });

        it('returns null for an empty string', () => {
            expect(util['textOrNull']('')).toBeNull();
        });
    });

    describe('nameOrNull', () => {
        it('returns the name of a group', () => {
            expect(util['nameOrNull']({ name: 'Blink' })).toBe('Blink');
        });

        it('returns null for a group with no name', () => {
            expect(util['nameOrNull']({})).toBeNull();
        });
    });
});
