/** @public */
export const StorageObjectKeyRegex = /^[A-Za-z0-9_./-]+$/;

/** @public */
export const StorageObjectKeyStructureInvalidRegex =
    /^\/|\/$|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/;

/** @public */
export const StorageObjectKeyMaxLength = 1024;

/** @public */
export const StoragePublicCacheControl = 'public, max-age=31536000, immutable';

/** @public */
export const StorageCrossOriginResourcePolicyHeaderName =
    'Cross-Origin-Resource-Policy';

/** @public */
export const StorageCrossOriginResourcePolicy = 'cross-origin';

/** @public */
export const StorageLocalSigningEncryptionPurpose = 'StorageLocalSigning';

/** @public */
export const StorageStoredUploadStoreKey = 'StorageStoredUploadStore';

/** @public */
export const StorageUploadOptionsMetaKey = 'StorageUploadOptionsMetaKey';
