import { RequestUserAgentResponseSchema } from '@common/request/dtos/response/request.user-agent.response.dto';

describe('RequestUserAgentResponseSchema', () => {
    const payload = {
        ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3_1 like Mac OS X)',
        browser: {
            name: 'Chrome',
            version: '112.0.5615.49',
            major: '112',
            type: 'mobile',
        },
        cpu: {
            architecture: 'amd64',
        },
        device: {
            type: 'mobile',
            vendor: 'Apple',
            model: 'iPhone',
        },
        engine: {
            name: 'WebKit',
            version: '537.36',
        },
        os: {
            name: 'iOS',
            version: '16.3.1',
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = RequestUserAgentResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = RequestUserAgentResponseSchema.parse({
            ...payload,
            extra: 'field',
        });

        expect(result).toEqual(payload);
    });

    it('accepts every group nulled out', () => {
        const nulledPayload = {
            ua: null,
            browser: null,
            cpu: null,
            device: null,
            engine: null,
            os: null,
        };

        const result = RequestUserAgentResponseSchema.parse(nulledPayload);

        expect(result).toEqual(nulledPayload);
    });

    it('accepts a nested field nulled out inside a present group', () => {
        const partialGroupPayload = {
            ...payload,
            browser: {
                name: null,
                version: null,
                major: null,
                type: null,
            },
        };

        const result =
            RequestUserAgentResponseSchema.parse(partialGroupPayload);

        expect(result).toEqual(partialGroupPayload);
    });

    it('rejects a missing required group', () => {
        const { browser: _browser, ...withoutBrowser } = payload;

        const result = RequestUserAgentResponseSchema.safeParse(withoutBrowser);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['browser'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(RequestUserAgentResponseSchema.shape.ua.meta()).toEqual({
            description: 'Raw user-agent string from the request',
            example: expect.any(String),
        });
        expect(RequestUserAgentResponseSchema.shape.browser.meta()).toEqual({
            description: 'Browser details parsed from the user agent',
            example: {
                name: 'Chrome',
                version: '112.0.5615.49',
                major: '112',
                type: 'mobile',
            },
        });
        expect(
            RequestUserAgentResponseSchema.shape.browser
                .unwrap()
                .shape.name.meta()
        ).toEqual({
            description: 'Browser name parsed from the user agent',
            example: 'Chrome',
        });
        expect(
            RequestUserAgentResponseSchema.shape.browser
                .unwrap()
                .shape.version.meta()
        ).toEqual({
            description: 'Full browser version parsed from the user agent',
            example: '112.0.5615.49',
        });
        expect(
            RequestUserAgentResponseSchema.shape.browser
                .unwrap()
                .shape.major.meta()
        ).toEqual({
            description: 'Major browser version parsed from the user agent',
            example: '112',
        });
        expect(
            RequestUserAgentResponseSchema.shape.browser
                .unwrap()
                .shape.type.meta()
        ).toEqual({
            description: 'Browser type parsed from the user agent',
            example: 'mobile',
        });
        expect(RequestUserAgentResponseSchema.shape.cpu.meta()).toEqual({
            description: 'CPU details parsed from the user agent',
            example: { architecture: 'amd64' },
        });
        expect(
            RequestUserAgentResponseSchema.shape.cpu
                .unwrap()
                .shape.architecture.meta()
        ).toEqual({
            description: 'CPU architecture parsed from the user agent',
            example: 'amd64',
        });
        expect(RequestUserAgentResponseSchema.shape.device.meta()).toEqual({
            description: 'Device details parsed from the user agent',
            example: { type: 'mobile', vendor: 'Apple', model: 'iPhone' },
        });
        expect(
            RequestUserAgentResponseSchema.shape.device
                .unwrap()
                .shape.type.meta()
        ).toEqual({
            description: 'Device type parsed from the user agent',
            example: 'mobile',
        });
        expect(
            RequestUserAgentResponseSchema.shape.device
                .unwrap()
                .shape.vendor.meta()
        ).toEqual({
            description: 'Device vendor parsed from the user agent',
            example: 'Apple',
        });
        expect(
            RequestUserAgentResponseSchema.shape.device
                .unwrap()
                .shape.model.meta()
        ).toEqual({
            description: 'Device model parsed from the user agent',
            example: 'iPhone',
        });
        expect(RequestUserAgentResponseSchema.shape.engine.meta()).toEqual({
            description: 'Rendering engine details parsed from the user agent',
            example: { name: 'WebKit', version: '537.36' },
        });
        expect(
            RequestUserAgentResponseSchema.shape.engine
                .unwrap()
                .shape.name.meta()
        ).toEqual({
            description: 'Rendering engine name parsed from the user agent',
            example: 'WebKit',
        });
        expect(
            RequestUserAgentResponseSchema.shape.engine
                .unwrap()
                .shape.version.meta()
        ).toEqual({
            description: 'Rendering engine version parsed from the user agent',
            example: '537.36',
        });
        expect(RequestUserAgentResponseSchema.shape.os.meta()).toEqual({
            description: 'Operating system details parsed from the user agent',
            example: { name: 'iOS', version: '16.3.1' },
        });
        expect(
            RequestUserAgentResponseSchema.shape.os.unwrap().shape.name.meta()
        ).toEqual({
            description: 'Operating system name parsed from the user agent',
            example: 'iOS',
        });
        expect(
            RequestUserAgentResponseSchema.shape.os
                .unwrap()
                .shape.version.meta()
        ).toEqual({
            description: 'Operating system version parsed from the user agent',
            example: '16.3.1',
        });
    });
});
