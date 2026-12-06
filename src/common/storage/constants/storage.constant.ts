import { EnumStorageVisibility } from '@generated/prisma-client/client';

/** @public */
export const StorageObjectKeyRegex = /^[A-Za-z0-9_./-]+$/;

/** @public */
export const StorageObjectKeyStructureInvalidRegex =
    /^\/|\/$|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/;

/** @public */
export const StorageObjectKeyMaxLength = 1024;

/** @public */
export const StorageAssetExample = {
    key: 'users/0199a7a4-7c1e-7cc3-9d6e-4a6b2f1f0c11/profile/0199a7a4-8f2d-7a10-b3c5-1d2e3f4a5b6c.jpg',
    visibility: EnumStorageVisibility.public,
    contentType: 'image/jpeg',
    url: 'https://cdn.example.com/users/0199a7a4-7c1e-7cc3-9d6e-4a6b2f1f0c11/profile/0199a7a4-8f2d-7a10-b3c5-1d2e3f4a5b6c.jpg',
};

/** @public */
export const StorageContentTypeSampleBytes = 4096;

/** @public */
export const StorageDeleteBatchSize = 1000;

/** @public */
export const StoragePublicCacheControl = 'public, max-age=31536000, immutable';

/** @public */
export const StorageCrossOriginResourcePolicyHeaderName =
    'Cross-Origin-Resource-Policy';

/** @public */
export const StorageCrossOriginResourcePolicy = 'cross-origin';

/** @public */
export const StorageStoredUploadStoreKey = 'StorageStoredUploadStore';

/** @public */
export const StorageUploadOptionsMetaKey = 'StorageUploadOptionsMetaKey';
