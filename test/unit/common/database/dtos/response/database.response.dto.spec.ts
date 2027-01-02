import { DatabaseResponseSchema } from '@common/database/dtos/response/database.response.dto';

describe('DatabaseResponseSchema', () => {
    const row = {
        id: '507f1f77bcf86cd799439011',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: '507f1f77bcf86cd799439011',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: '507f1f77bcf86cd799439011',
        deletedAt: null,
        deletedBy: null,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = DatabaseResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = DatabaseResponseSchema.parse({
            ...row,
            extra: 'unexpected',
        });

        expect(result).toEqual(row);
    });

    it('accepts null on every nullable audit field', () => {
        const nullRow = {
            ...row,
            createdBy: null,
            updatedBy: null,
            deletedAt: null,
            deletedBy: null,
        };

        const result = DatabaseResponseSchema.parse(nullRow);

        expect(result).toEqual(nullRow);
    });

    it('rejects a missing required field', () => {
        const { id: _id, ...withoutId } = row;

        const result = DatabaseResponseSchema.safeParse(withoutId);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['id'], code: 'invalid_type' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(DatabaseResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(DatabaseResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(DatabaseResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(DatabaseResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(DatabaseResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(DatabaseResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(DatabaseResponseSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
    });
});
