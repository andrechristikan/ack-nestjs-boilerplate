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

    it('declares the description and example of every field', () => {
        expect(StorageAssetResponseSchema.shape.key.meta()).toEqual({
            description: 'Object key of the stored asset',
            example: expect.any(String),
        });
        expect(StorageAssetResponseSchema.shape.contentType.meta()).toEqual({
            description: 'Content type the object is stored with',
            example: 'image/jpeg',
        });
        expect(StorageAssetResponseSchema.shape.size.meta()).toEqual({
            description: 'Size of the stored object in bytes',
            example: 48213,
        });
        expect(StorageAssetResponseSchema.shape.url.meta()).toEqual({
            description:
                'Public URL of a public asset; null for a private asset, which is delivered through a signed download',
            example: expect.any(String),
        });
    });
});
