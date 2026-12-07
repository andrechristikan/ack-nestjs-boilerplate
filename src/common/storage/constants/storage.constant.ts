/** @public */
export const StorageObjectKeyRegex = /^[A-Za-z0-9_./-]+$/;

/** @public */
export const StorageObjectKeyStructureInvalidRegex =
    /^\/|\/$|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/;

/** @public */
export const StorageObjectKeyMaxLength = 1024;

/** @public */
export const StorageStoredUploadStoreKey = 'StorageStoredUploadStore';

/** @public */
export const StorageUploadOptionsMetaKey = 'StorageUploadOptionsMetaKey';
