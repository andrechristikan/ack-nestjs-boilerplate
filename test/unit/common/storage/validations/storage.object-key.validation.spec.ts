import { StorageObjectKeySchema } from '@common/storage/validations/storage.object-key.validation';

describe('StorageObjectKeySchema', () => {
    it('accepts a key under its route and returns it unchanged', () => {
        const key = 'users/user-1/profile/photo.png';

        const result = StorageObjectKeySchema.safeParse(key);

        expect(result.error).toBeUndefined();
        expect(result.data).toBe(key);
    });

    it.each([
        ['a parent segment', 'users/../secret.png'],
        ['a leading slash', '/users/photo.png'],
        ['a trailing slash', 'users/photo.png/'],
        ['an empty segment', 'users//photo.png'],
    ])('rejects %s', (_label, key) => {
        const result = StorageObjectKeySchema.safeParse(key);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'custom' }),
        ]);
    });

    it('rejects an empty key', () => {
        const result = StorageObjectKeySchema.safeParse('');

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'too_small' }),
            expect.objectContaining({ path: [], code: 'invalid_format' }),
        ]);
    });

    it('rejects a character outside the allowed set', () => {
        const result = StorageObjectKeySchema.safeParse('users/$&/photo.png');

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_format' }),
        ]);
    });

    it('rejects a key longer than 1024 characters', () => {
        const result = StorageObjectKeySchema.safeParse('a'.repeat(1025));

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'too_big' }),
        ]);
    });
});
