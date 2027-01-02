import { StorageSignedUploadCompleteRequestSchema } from '@common/storage/dtos/request/storage.signed-upload-complete.request.dto';

describe('StorageSignedUploadCompleteRequestSchema', () => {
    it('accepts a staged key', () => {
        const body = { key: 'users/user-1/profile/upload-1.png' };

        const result = StorageSignedUploadCompleteRequestSchema.parse(body);

        expect(result).toEqual(body);
    });

    it.each([
        ['a parent segment', 'users/../admin/file.png', 'custom'],
        ['a leading slash', '/users/user-1/file.png', 'custom'],
        ['a replacement token', 'users/$&/file.png', 'invalid_format'],
        ['a query character', 'users/user-1/file.png?x=1', 'invalid_format'],
        ['an empty segment', 'users//file.png', 'custom'],
    ])('rejects %s', (_label, key, code) => {
        const result = StorageSignedUploadCompleteRequestSchema.safeParse({
            key,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['key'], code }),
        ]);
    });

    it('rejects an empty key', () => {
        const result = StorageSignedUploadCompleteRequestSchema.safeParse({
            key: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['key'], code: 'too_small' }),
            expect.objectContaining({ path: ['key'], code: 'invalid_format' }),
        ]);
    });

    it('rejects a key longer than 1024 characters', () => {
        const result = StorageSignedUploadCompleteRequestSchema.safeParse({
            key: `users/${'a'.repeat(1024)}`,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['key'], code: 'too_big' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            StorageSignedUploadCompleteRequestSchema.shape.key.meta()
        ).toEqual({
            description: 'Upload key returned by the signed upload',
            example:
                'users/0199a7a4-7c1e-7cc3-9d6e-4a6b2f1f0c11/profile/0199a7a4-8f2d-7a10-b3c5-1d2e3f4a5b6c.jpg',
        });
    });

    it('rejects a client size or visibility', () => {
        const result = StorageSignedUploadCompleteRequestSchema.safeParse({
            key: 'users/user-1/profile/upload-1.png',
            size: 10,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });
});
