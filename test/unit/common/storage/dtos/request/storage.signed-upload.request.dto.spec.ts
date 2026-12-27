import { StorageSignedUploadRequestSchema } from '@common/storage/dtos/request/storage.signed-upload.request.dto';

describe('StorageSignedUploadRequestSchema', () => {
    it('accepts a positive integer size', () => {
        const result = StorageSignedUploadRequestSchema.parse({ size: 1 });

        expect(result).toEqual({ size: 1 });
    });

    it.each([
        ['zero', 0, 'too_small'],
        ['a negative size', -10, 'too_small'],
        ['a non-integer size', 1.5, 'invalid_type'],
    ])('rejects %s', (_label, size, code) => {
        const result = StorageSignedUploadRequestSchema.safeParse({ size });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['size'], code }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = StorageSignedUploadRequestSchema.safeParse({
            size: 1,
            visibility: 'public',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(StorageSignedUploadRequestSchema.shape.size.meta()).toEqual({
            description:
                'Exact size in bytes of the file the client will upload',
            example: 102400,
        });
    });
});
