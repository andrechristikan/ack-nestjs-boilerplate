import { DatabaseUuidSchema } from '@common/database/validations/database.uuid.validation';

describe('DatabaseUuidSchema', () => {
    it('parses a version 7 UUID', () => {
        const id = '019b0000-0000-7000-8000-000000000001';

        expect(DatabaseUuidSchema.parse(id)).toBe(id);
    });

    it('rejects a value that is not a UUID', () => {
        const result = DatabaseUuidSchema.safeParse('507f1f77bcf86cd799439011');

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_format' }),
        ]);
    });
});
