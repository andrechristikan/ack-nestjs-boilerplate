import { EnumApiKeyType } from '@generated/prisma-client/client';
import { ApiKeyCreateResponseSchema } from '@modules/api-key/dtos/response/api-key.create.response.dto';

describe('ApiKeyCreateResponseSchema', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    const row = {
        id: 'api-key-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt,
        updatedBy: 'user-1',
        isActive: true,
        startAt: null,
        endAt: null,
        name: 'Acme Api Key',
        type: EnumApiKeyType.default,
        key: 'local_abc123',
        secret: 'plain-secret-value',
    };

    it('parses a row into exactly the declared fields, secret included', () => {
        const result = ApiKeyCreateResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('rejects a missing secret', () => {
        const { secret: _secret, ...rest } = row;

        const result = ApiKeyCreateResponseSchema.safeParse(rest);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['secret'], code: 'invalid_type' }),
        ]);
    });

    it('strips the hash out of the parsed result', () => {
        const result = ApiKeyCreateResponseSchema.parse({
            ...row,
            hash: 'hashed-secret',
        });

        expect(result).toEqual(row);
        expect(result).not.toHaveProperty('hash');
    });

    it('declares the description and example of every field', () => {
        expect(ApiKeyCreateResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(ApiKeyCreateResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(ApiKeyCreateResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(ApiKeyCreateResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(ApiKeyCreateResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(ApiKeyCreateResponseSchema.shape.isActive.meta()).toEqual({
            description: 'Active flag of api key',
            example: true,
        });
        expect(ApiKeyCreateResponseSchema.shape.startAt.meta()).toEqual({
            description: 'Api Key start date',
            example: expect.any(Date),
        });
        expect(ApiKeyCreateResponseSchema.shape.endAt.meta()).toEqual({
            description: 'Api Key end date',
            example: expect.any(Date),
        });
        expect(ApiKeyCreateResponseSchema.shape.name.meta()).toEqual({
            description: 'Name of api key',
            example: expect.any(String),
        });
        expect(ApiKeyCreateResponseSchema.shape.type.meta()).toEqual({
            description: 'Type of api key',
            example: EnumApiKeyType.default,
        });
        expect(ApiKeyCreateResponseSchema.shape.key.meta()).toEqual({
            description: 'Unique key of api key',
            example: expect.any(String),
        });
        expect(ApiKeyCreateResponseSchema.shape.secret.meta()).toEqual({
            description: 'Secret key of ApiKey, only show at once',
            example: expect.any(String),
        });
    });
});
