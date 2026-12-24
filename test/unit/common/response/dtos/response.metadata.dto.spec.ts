import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { ResponseMetadataSchema } from '@common/response/dtos/response.metadata.dto';

describe('ResponseMetadataSchema', () => {
    const payload = {
        language: EnumMessageLanguage.en,
        timestamp: '2026-01-01T00:00:00.000Z',
        timezone: 'Asia/Jakarta',
        version: '1',
        repoVersion: '1.0.0',
        requestId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
        correlationId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = ResponseMetadataSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = ResponseMetadataSchema.parse({
            ...payload,
            secret: 'token',
        });

        expect(result).toEqual(payload);
        expect(result).not.toHaveProperty('secret');
    });

    it('rejects a missing required field', () => {
        const { language: _language, ...incomplete } = payload;

        const result = ResponseMetadataSchema.safeParse(incomplete);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['language'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a missing requestId', () => {
        const { requestId: _requestId, ...incomplete } = payload;

        const result = ResponseMetadataSchema.safeParse(incomplete);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['requestId'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects a missing correlationId', () => {
        const { correlationId: _correlationId, ...incomplete } = payload;

        const result = ResponseMetadataSchema.safeParse(incomplete);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['correlationId'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('accepts a null requestId', () => {
        const result = ResponseMetadataSchema.parse({
            ...payload,
            requestId: null,
        });

        expect(result.requestId).toBeNull();
    });

    it('accepts a null correlationId', () => {
        const result = ResponseMetadataSchema.parse({
            ...payload,
            correlationId: null,
        });

        expect(result.correlationId).toBeNull();
    });

    it('rejects a language outside the enum', () => {
        const result = ResponseMetadataSchema.safeParse({
            ...payload,
            language: 'klingon',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['language'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('accepts an ISO timestamp with an offset', () => {
        const result = ResponseMetadataSchema.parse({
            ...payload,
            timestamp: '2026-01-01T07:00:00.000+07:00',
        });

        expect(result.timestamp).toBe('2026-01-01T07:00:00.000+07:00');
    });

    it('rejects a numeric timestamp', () => {
        const result = ResponseMetadataSchema.safeParse({
            ...payload,
            timestamp: Date.UTC(2022, 7, 10),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['timestamp'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(ResponseMetadataSchema.shape.language.meta()).toEqual({
            description: 'Language of the response message',
            example: EnumMessageLanguage.en,
        });
        expect(ResponseMetadataSchema.shape.timestamp.meta()).toEqual({
            description: 'Timestamp of the response as an ISO-8601 string',
            example: '2022-08-10T14:22:17.231+07:00',
        });
        expect(ResponseMetadataSchema.shape.timezone.meta()).toEqual({
            description: 'Timezone of the response',
            example: 'Asia/Jakarta',
        });
        expect(ResponseMetadataSchema.shape.version.meta()).toEqual({
            description: 'Version of the API',
            example: '1',
        });
        expect(ResponseMetadataSchema.shape.repoVersion.meta()).toEqual({
            description: 'Repository version of the application',
            example: '1.0.0',
        });
        expect(ResponseMetadataSchema.shape.requestId.meta()).toEqual({
            description: 'Unique ID of this request',
            example: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
        });
        expect(ResponseMetadataSchema.shape.correlationId.meta()).toEqual({
            description: 'Correlation ID for distributed tracing',
            example: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
        });
    });
});
