import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { ResponseErrorSchema } from '@common/response/dtos/response.error.dto';

describe('ResponseErrorSchema', () => {
    const base = {
        statusCode: 40000,
        message: 'error message',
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

    it('parses the base envelope with every optional field omitted', () => {
        const result = ResponseErrorSchema.parse(base);

        expect(result).toEqual(base);
    });

    it('parses module, statusCodeKey, and data alongside the base envelope', () => {
        const payload = {
            ...base,
            module: 'user',
            statusCodeKey: 'notFound',
            data: { foo: 'bar' },
        };

        const result = ResponseErrorSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses field-level validation errors', () => {
        const payload = {
            ...base,
            errors: [
                {
                    key: 'tooSmall',
                    property: 'email',
                    message: 'email is below the minimum allowed.',
                },
            ],
        };

        const result = ResponseErrorSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses row-level import errors', () => {
        const payload = {
            ...base,
            errors: [
                {
                    row: 3,
                    errors: [
                        {
                            key: 'tooSmall',
                            property: 'email',
                            message: 'email is below the minimum allowed.',
                        },
                    ],
                },
            ],
        };

        const result = ResponseErrorSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = ResponseErrorSchema.parse({
            ...base,
            secret: 'token',
        });

        expect(result).toEqual(base);
        expect(result).not.toHaveProperty('secret');
    });

    it('rejects an errors value matching neither union member', () => {
        const result = ResponseErrorSchema.safeParse({
            ...base,
            errors: ['not-an-object'],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['errors'],
                code: 'invalid_union',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(ResponseErrorSchema.shape.statusCode.meta()).toEqual({
            description: 'return specific status code for every route',
            example: 200,
        });
        expect(ResponseErrorSchema.shape.message.meta()).toEqual({
            description: 'Message base on language',
            example: 'message route',
        });
        expect(ResponseErrorSchema.shape.metadata.meta()).toEqual({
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
        expect(ResponseErrorSchema.shape.data.meta()).toEqual({
            description:
                'Data an HTTP exception carries in its response object; absent on every other error',
            example: { key: 'value' },
        });
        expect(ResponseErrorSchema.shape.module.meta()).toEqual({
            description: 'Owning module of the error',
            example: 'user',
        });
        expect(ResponseErrorSchema.shape.statusCodeKey.meta()).toEqual({
            description: 'Status-code enum key of the error',
            example: 'notFound',
        });
        expect(ResponseErrorSchema.shape.errors.meta()).toEqual({
            description:
                'Field errors of a request body, or row errors of an imported file',
        });
    });
});
