import type { EnumStorageDisk } from '@generated/prisma-client/client';
import type { S3Disk } from '@nestjs/storage';
import type { EnumFileExtension } from '@common/file/enums/file.enum';
import type { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';

export interface IStorageAssetReference {
    disk: EnumStorageDisk;
    key: string;
}

export interface IStorageAsset extends IStorageAssetReference {
    contentType: string;
    size: number;
    etag: string | null;
}

export interface IStorageAssetView {
    key: string;
    contentType: string;
    size: number;
    url: string | null;
}

export type IStorageDisks = Record<EnumStorageDisk, S3Disk>;

export interface IStorageSignedUpload {
    key: string;
    url: string;
    method: 'PUT';
    headers: Record<string, string>;
    expiresInMs: number;
}

export interface IStorageSignedDownload {
    url: string;
    expiresInMs: number;
}

export interface IStorageSignedUploadOptions {
    extension: EnumFileExtension;
    size: number;
    expiresInMs: number;
}

export interface IStorageSignedDownloadOptions {
    expiresInMs: number;
    filename?: string;
}

export interface IStorageConfirmed {
    status: EnumStorageConfirmStatus.confirmed;
    asset: IStorageAsset;
    body: Buffer | null;
}

export interface IStorageConfirmRefused {
    status: Exclude<
        EnumStorageConfirmStatus,
        EnumStorageConfirmStatus.confirmed
    >;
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
