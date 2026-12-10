import type { EnumStorageDisk } from '@generated/prisma-client/client';
import type { StorageDisk, StorageSignedUpload } from '@nestjs/storage';
import type { EnumFileExtension } from '@common/file/enums/file.enum';
import type {
    EnumStorageConfirmRefusal,
    EnumStorageConfirmStatus,
} from '@common/storage/enums/storage.enum';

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
    extension: EnumFileExtension;
    size: number;
}

export interface IStorageConfirmed {
    status: EnumStorageConfirmStatus.confirmed;
    asset: IStoredAsset;
    body: Buffer | null;
}

export interface IStorageConfirmRefused {
    status: EnumStorageConfirmRefusal;
}

export type IStorageConfirm = IStorageConfirmed | IStorageConfirmRefused;

export interface IStorageMultipartDeclaration {
    extension: EnumFileExtension;
    totalSize: number;
    partSize: number;
}

export interface IStorageMultipartUpload {
    key: string;
    uploadId: string;
}

export interface IStorageMultipartPart {
    partNumber: number;
    etag: string;
    size: number;
}

export interface IStorageTarget {
    disk: EnumStorageDisk;
    scopePrefix: string;
}
