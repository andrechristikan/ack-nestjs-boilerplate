import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';

describe('DatabaseMongoIdSchema', () => {
    it('parses a 24-character hex string', () => {
        const id = '507f1f77bcf86cd799439011';

        expect(DatabaseMongoIdSchema.parse(id)).toBe(id);
    });

    it('rejects a value shorter than 24 characters', () => {
        const result = DatabaseMongoIdSchema.safeParse('a'.repeat(23));

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'too_small' }),
        ]);
    });

    it('rejects a value carrying a non-hex character', () => {
        const result = DatabaseMongoIdSchema.safeParse(`${'a'.repeat(23)}z`);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_format' }),
        ]);
    });
});
