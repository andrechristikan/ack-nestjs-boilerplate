import { StorageAssetResponseSchema } from '@common/storage/dtos/response/storage.asset.response.dto';

describe('StorageAssetResponseSchema', () => {
    const publicAsset = {
        key: 'users/user-1/profile/photo.png',
        contentType: 'image/png',
        size: 2048,
        url: 'https://cdn.example.com/users/user-1/profile/photo.png',
    };

    it('keeps the declared fields of a public asset with its url', () => {
        const result = StorageAssetResponseSchema.parse(publicAsset);

        expect(result).toEqual(publicAsset);
    });

    it('accepts a private asset with a null url', () => {
        const privateAsset = {
            ...publicAsset,
            url: null,
        };

        const result = StorageAssetResponseSchema.parse(privateAsset);

        expect(result).toEqual(privateAsset);
    });

    it('rejects an asset with no size', () => {
        const { size: _size, ...withoutSize } = publicAsset;

        expect(
            StorageAssetResponseSchema.safeParse(withoutSize).error?.issues
        ).toEqual([
            expect.objectContaining({ path: ['size'], code: 'invalid_type' }),
        ]);
    });

    it('strips the stored etag, disk, and undeclared provider fields', () => {
        const result = StorageAssetResponseSchema.parse({
            ...publicAsset,
            disk: 'public',
            etag: '"etag-1"',
            bucket: 'ack-public',
            completedUrl: 'https://bucket.s3.amazonaws.com/key',
            path: '/var/storage/public/key',
        });

        expect(result).toEqual(publicAsset);
    });
});
