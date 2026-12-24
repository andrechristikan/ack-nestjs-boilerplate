import { EnumApiKeyType } from '@generated/prisma-client/client';
import { ApiKeyResponseSchema } from '@modules/api-key/dtos/response/api-key.response.dto';

describe('ApiKeyResponseSchema', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    const startAt = new Date('2026-01-03T00:00:00.000Z');
    const endAt = new Date('2026-02-01T00:00:00.000Z');
    const row = {
        id: 'api-key-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt,
        updatedBy: 'user-1',
        isActive: true,
        startAt,
        endAt,
        name: 'Acme Api Key',
        type: EnumApiKeyType.default,
        key: 'local_abc123',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = ApiKeyResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses null startAt and endAt', () => {
        const result = ApiKeyResponseSchema.parse({
            ...row,
            startAt: null,
            endAt: null,
        });

        expect(result).toEqual({ ...row, startAt: null, endAt: null });
    });

    it('strips deletedAt, deletedBy, and any other undeclared key', () => {
        const result = ApiKeyResponseSchema.parse({
            ...row,
            deletedAt: null,
            deletedBy: null,
            hash: 'secret-hash',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(ApiKeyResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(ApiKeyResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(ApiKeyResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(ApiKeyResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(ApiKeyResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(ApiKeyResponseSchema.shape.isActive.meta()).toEqual({
            description: 'Active flag of api key',
            example: true,
        });
        expect(ApiKeyResponseSchema.shape.startAt.meta()).toEqual({
            description: 'Api Key start date',
            example: expect.any(Date),
        });
        expect(ApiKeyResponseSchema.shape.endAt.meta()).toEqual({
            description: 'Api Key end date',
            example: expect.any(Date),
        });
        expect(ApiKeyResponseSchema.shape.name.meta()).toEqual({
            description: 'Name of api key',
            example: expect.any(String),
        });
        expect(ApiKeyResponseSchema.shape.type.meta()).toEqual({
            description: 'Type of api key',
            example: EnumApiKeyType.default,
        });
        expect(ApiKeyResponseSchema.shape.key.meta()).toEqual({
            description: 'Unique key of api key',
            example: expect.any(String),
        });
    });
});
