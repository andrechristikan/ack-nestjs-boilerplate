import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { ResponseSchema } from '@common/response/dtos/response.dto';

describe('ResponseSchema', () => {
    const payload = {
        statusCode: 200,
        message: 'message endpoint',
        metadata: {
            language: EnumMessageLanguage.en,
            timestamp: '2026-01-01T00:00:00.000Z',
            timezone: 'Asia/Jakarta',
            version: '1',
            repoVersion: '1.0.0',
            requestId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
            correlationId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = ResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = ResponseSchema.parse({ ...payload, data: 'leak' });

        expect(result).toEqual(payload);
        expect(result).not.toHaveProperty('data');
    });

    it('rejects a missing required field', () => {
        const { message: _message, ...incomplete } = payload;

        const result = ResponseSchema.safeParse(incomplete);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['message'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(ResponseSchema.shape.statusCode.meta()).toEqual({
            description: 'return specific status code for every route',
            example: 200,
        });
        expect(ResponseSchema.shape.message.meta()).toEqual({
            description: 'Message base on language',
            example: 'message route',
        });
        expect(ResponseSchema.shape.metadata.meta()).toEqual({
            description: 'Contain metadata about API',
            example: {
                language: EnumMessageLanguage.en,
                timestamp: '2022-08-10T14:22:17.231+07:00',
                timezone: 'Asia/Jakarta',
                version: '1',
                repoVersion: '1.0.0',
                requestId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
                correlationId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
            },
        });
    });
});
