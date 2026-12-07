import type { EnumStorageDisk } from '@generated/prisma-client/client';
import type { StorageDisk, StorageSignedUpload } from '@nestjs/storage';
import type { EnumFileExtension } from '@common/file/enums/file.enum';

export interface IStoredAssetReference {
    disk: EnumStorageDisk;
    key: string;
}

export interface IStoredAsset extends IStoredAssetReference {
    contentType: string;
    size: number;
    etag: string | null;
}

export type IStorageDisks = Record<EnumStorageDisk, StorageDisk>;

export interface IStorageSignedUpload extends StorageSignedUpload {
    key: string;
}

export interface IStorageSignedDownload {
    url: string;
    expiresAt: Date;
}

export interface IStorageSignedUploadOptions {
    contentType: string;
    size: number;
}

export interface IStorageTarget {
    disk: EnumStorageDisk;
    scopePrefix: string;
}

export interface IStorageUploadSingleOptions {
    fieldName: string;
    disk: EnumStorageDisk;
    scopePrefixPatternConfigKey: string;
    maxSizeInBytesConfigKey: string;
    extensions: readonly EnumFileExtension[];
}
