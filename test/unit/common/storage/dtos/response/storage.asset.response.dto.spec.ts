import { StorageAssetResponseSchema } from '@common/storage/dtos/response/storage.asset.response.dto';

describe('StorageAssetResponseSchema', () => {
    const publicAsset = {
        key: 'users/user-1/profile/photo.png',
        contentType: 'image/png',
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

    it('strips the stored size, etag, disk, and undeclared provider fields', () => {
        const result = StorageAssetResponseSchema.parse({
            ...publicAsset,
            disk: 'public',
            size: 2048,
            etag: '"etag-1"',
            bucket: 'ack-public',
            completedUrl: 'https://bucket.s3.amazonaws.com/key',
            path: '/var/storage/public/key',
        });

        expect(result).toEqual(publicAsset);
    });
});
