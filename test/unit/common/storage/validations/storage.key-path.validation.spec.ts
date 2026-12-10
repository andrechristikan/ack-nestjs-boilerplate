import { StorageKeyPathSchema } from '@common/storage/validations/storage.key-path.validation';

describe('StorageKeyPathSchema', () => {
    it('joins the wildcard segments into the object key', () => {
        const result = StorageKeyPathSchema.parse([
            'users',
            'user-1',
            'profile',
            'photo.png',
        ]);

        expect(result).toBe('users/user-1/profile/photo.png');
    });

    it('rejects no segment', () => {
        const result = StorageKeyPathSchema.safeParse([]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'too_small' }),
        ]);
    });

    it.each([
        ['a parent segment', ['users', '..', 'secret.png']],
        ['an empty segment', ['users', '', 'photo.png']],
    ])('rejects %s', (_label, segments) => {
        const result = StorageKeyPathSchema.safeParse(segments);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'custom' }),
        ]);
    });

    it('rejects a replacement token', () => {
        const result = StorageKeyPathSchema.safeParse([
            'users',
            '$&',
            'photo.png',
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_format' }),
        ]);
    });

    it('rejects a key longer than 1024 characters', () => {
        const result = StorageKeyPathSchema.safeParse(['a'.repeat(1025)]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'too_big' }),
        ]);
    });

    it('rejects a value that is not a segment list', () => {
        const result = StorageKeyPathSchema.safeParse('users/photo.png');

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_type' }),
        ]);
    });
});
