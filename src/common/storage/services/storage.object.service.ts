import type { Readable } from 'node:stream';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    InjectDisk,
    S3Disk,
    StorageFileNotFoundError,
    StorageMultipartUploadError,
} from '@nestjs/storage';
import type { StorageWriteResult } from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { FileSniffSizeInBytes } from '@common/file/constants/file.constant';
import { FileExtensionContract } from '@common/file/contracts/file.extension.contract';
import type { EnumFileExtension } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import type {
    IStorageAsset,
    IStorageAssetReference,
    IStorageAssetView,
    IStorageConfirm,
    IStorageDisks,
    IStorageMultipartDeclaration,
    IStorageMultipartPart,
    IStorageMultipartUpload,
    IStorageSignedDownload,
    IStorageSignedDownloadOptions,
    IStorageSignedUpload,
    IStorageSignedUploadOptions,
    IStorageTarget,
} from '@common/storage/interfaces/storage.interface';
import { StorageUnavailableException } from '@common/storage/exceptions/storage.unavailable.exception';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';
import { StorageMultipartPartCountExceededException } from '@common/storage/exceptions/storage.multipart-part-count-exceeded.exception';
import { StorageMultipartPartNumberInvalidException } from '@common/storage/exceptions/storage.multipart-part-number-invalid.exception';
import { StorageMultipartPartsInvalidException } from '@common/storage/exceptions/storage.multipart-parts-invalid.exception';
import { StorageMultipartPartSizeInvalidException } from '@common/storage/exceptions/storage.multipart-part-size-invalid.exception';
import {
    StorageMultipartMaxPartCount,
    StorageMultipartMinPartSizeInBytes,
} from '@common/storage/constants/storage.constant';

@Injectable()
export class StorageObjectService {
    private readonly probeTimeoutInMs: number;
    private readonly disks: IStorageDisks;

    constructor(
        @InjectDisk(EnumStorageDisk.public)
        private readonly publicDisk: S3Disk,
        @InjectDisk(EnumStorageDisk.private)
        private readonly privateDisk: S3Disk,
        private readonly configService: ConfigService,
        private readonly databaseUtil: DatabaseUtil,
        private readonly storageErrorUtil: StorageErrorUtil,
        private readonly fileService: FileService
    ) {
        this.probeTimeoutInMs = this.configService.get<number>(
            'storage.probeTimeoutInMs'
        )!;
        this.disks = {
            [EnumStorageDisk.public]: this.publicDisk,
            [EnumStorageDisk.private]: this.privateDisk,
        };
    }

    private toException(error: unknown): AppBaseException {
        return this.storageErrorUtil.translate(error);
    }

    private isPublic(disk: EnumStorageDisk): boolean {
        return disk === EnumStorageDisk.public;
    }

    private toStoredAsset(
        disk: EnumStorageDisk,
        result: StorageWriteResult
    ): IStorageAsset {
        return {
            key: result.key,
            disk,
            contentType: result.contentType,
            size: result.size,
            etag: result.etag ?? null,
        };
    }

    private createKey(
        scopePrefix: string,
        extension: EnumFileExtension
    ): string {
        const id = this.databaseUtil.createId();

        return `${scopePrefix}${id}.${extension}`;
    }

    private validateMultipartDeclaration({
        totalSize,
        partSize,
    }: IStorageMultipartDeclaration): number {
        if (!Number.isInteger(totalSize) || totalSize <= 0) {
            throw new StorageSizeInvalidException();
        }

        if (
            !Number.isInteger(partSize) ||
            partSize < StorageMultipartMinPartSizeInBytes
        ) {
            throw new StorageMultipartPartSizeInvalidException();
        }

        const partCount = Math.ceil(totalSize / partSize);
        if (partCount > StorageMultipartMaxPartCount) {
            throw new StorageMultipartPartCountExceededException();
        }

        return partCount;
    }

    private getMultipartPartSize(
        { totalSize, partSize }: IStorageMultipartDeclaration,
        partCount: number,
        partNumber: number
    ): number {
        if (partNumber < partCount) {
            return partSize;
        }

        return totalSize - (partCount - 1) * partSize;
    }

    toAssetView(asset: IStorageAsset): IStorageAssetView;
    toAssetView(asset: IStorageAsset | null): IStorageAssetView | null;
    toAssetView(asset: IStorageAsset | null): IStorageAssetView | null {
        if (!asset) {
            return null;
        }

        let url: string | null = null;
        const isPublic = this.isPublic(asset.disk);
        if (isPublic) {
            url = this.disks[asset.disk].url(asset.key);
        }

        return {
            key: asset.key,
            contentType: asset.contentType,
            size: asset.size,
            url,
        };
    }

    /** Resolves `null` when the disk holds no object at the key. */
    async stat(asset: IStorageAssetReference): Promise<IStorageAsset | null> {
        const disk = this.disks[asset.disk];
        try {
            const metadata = await disk.stat(asset.key);
            return this.toStoredAsset(asset.disk, metadata);
        } catch (error: unknown) {
            if (error instanceof StorageFileNotFoundError) {
                return null;
            }

            throw this.toException(error);
        }
    }

    /** Resolves `null` when the disk holds no object at the key. */
    async readBytes(
        asset: IStorageAssetReference,
        length: number
    ): Promise<Buffer | null> {
        const disk = this.disks[asset.disk];
        try {
            const download = await disk.get(asset.key, {
                range: { start: 0, end: length - 1 },
            });
            const chunks: Buffer[] = [];
            for await (const chunk of download.body) {
                chunks.push(Buffer.from(chunk as Uint8Array));
            }
            return Buffer.concat(chunks).subarray(0, length);
        } catch (error: unknown) {
            if (error instanceof StorageFileNotFoundError) {
                return null;
            }

            throw this.toException(error);
        }
    }

    /** Reads the real size and content of the object at the key; throws no feature exception, the caller maps each refusal; `body` holds the whole object for a text extension and is `null` otherwise. */
    async confirm(
        asset: IStorageAssetReference,
        extension: EnumFileExtension,
        maxSizeInBytes: number
    ): Promise<IStorageConfirm> {
        // Sequential by design: cheap check before the external work it guards
        const stored = await this.stat(asset);
        if (stored === null) {
            return { status: EnumStorageConfirmStatus.missing };
        }

        if (stored.size === 0) {
            return { status: EnumStorageConfirmStatus.empty };
        }

        if (stored.size > maxSizeInBytes) {
            return { status: EnumStorageConfirmStatus.tooLarge };
        }

        const { isText } = FileExtensionContract[extension];
        const head = await this.readBytes(
            asset,
            isText ? stored.size : FileSniffSizeInBytes
        );
        if (head === null) {
            return { status: EnumStorageConfirmStatus.missing };
        }

        const isContentValid = await this.fileService.isContentOfExtension(
            head,
            extension
        );
        if (!isContentValid) {
            return { status: EnumStorageConfirmStatus.invalidContent };
        }

        return {
            status: EnumStorageConfirmStatus.confirmed,
            asset: stored,
            body: isText ? head : null,
        };
    }

    async createSignedUpload(
        { disk, scopePrefix }: IStorageTarget,
        { extension, size, expiresInMs }: IStorageSignedUploadOptions
    ): Promise<IStorageSignedUpload> {
        const key = this.createKey(scopePrefix, extension);
        const { mediaType: contentType } = FileExtensionContract[extension];

        try {
            const { url, method, headers } = await this.disks[
                disk
            ].signedUpload(key, {
                contentType,
                contentLength: size,
                expiresIn: expiresInMs,
            });

            return { key, url, method, headers, expiresInMs };
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async startMultipartUpload(
        { disk, scopePrefix }: IStorageTarget,
        declaration: IStorageMultipartDeclaration
    ): Promise<IStorageMultipartUpload> {
        this.validateMultipartDeclaration(declaration);
        const key = this.createKey(scopePrefix, declaration.extension);
        const { mediaType: contentType } =
            FileExtensionContract[declaration.extension];

        try {
            const { key: createdKey, uploadId } = await this.disks[
                disk
            ].createMultipartUpload(key, { contentType });

            return { key: createdKey, uploadId };
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async signMultipartPart(
        asset: IStorageAssetReference,
        uploadId: string,
        partNumber: number,
        declaration: IStorageMultipartDeclaration,
        expiresInMs: number
    ): Promise<IStorageSignedUpload> {
        const partCount = this.validateMultipartDeclaration(declaration);
        if (
            !Number.isInteger(partNumber) ||
            partNumber < 1 ||
            partNumber > partCount
        ) {
            throw new StorageMultipartPartNumberInvalidException();
        }

        const contentLength = this.getMultipartPartSize(
            declaration,
            partCount,
            partNumber
        );

        try {
            const { url, method, headers } = await this.disks[
                asset.disk
            ].signedUploadPart(asset.key, uploadId, partNumber, {
                contentLength,
                expiresIn: expiresInMs,
            });

            return { key: asset.key, url, method, headers, expiresInMs };
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    /** Resolves `null` when the upload is gone. */
    async listMultipartParts(
        asset: IStorageAssetReference,
        uploadId: string
    ): Promise<IStorageMultipartPart[] | null> {
        try {
            const parts = await this.disks[asset.disk].listUploadedParts(
                asset.key,
                uploadId
            );

            return parts.map(({ partNumber, etag, size }) => ({
                partNumber,
                etag,
                size,
            }));
        } catch (error: unknown) {
            if (
                error instanceof StorageMultipartUploadError &&
                error.status === HttpStatus.NOT_FOUND
            ) {
                return null;
            }

            throw this.toException(error);
        }
    }

    /** Answers the `missing` verdict when the upload is gone; the caller deletes an object whose confirm refuses. */
    async completeMultipartUpload(
        asset: IStorageAssetReference,
        uploadId: string,
        declaration: IStorageMultipartDeclaration,
        maxSizeInBytes: number
    ): Promise<IStorageConfirm> {
        const partCount = this.validateMultipartDeclaration(declaration);
        const parts = await this.listMultipartParts(asset, uploadId);
        if (parts === null) {
            return { status: EnumStorageConfirmStatus.missing };
        }

        const isLayoutMatched =
            parts.length === partCount &&
            parts.every(({ partNumber, size }, index) => {
                const expectedSize = this.getMultipartPartSize(
                    declaration,
                    partCount,
                    partNumber
                );

                return partNumber === index + 1 && size === expectedSize;
            });
        if (!isLayoutMatched) {
            throw new StorageMultipartPartsInvalidException();
        }

        try {
            await this.disks[asset.disk].completeMultipartUpload(
                asset.key,
                uploadId,
                parts.map(({ partNumber, etag }) => ({ partNumber, etag }))
            );
        } catch (error: unknown) {
            throw this.toException(error);
        }

        return this.confirm(asset, declaration.extension, maxSizeInBytes);
    }

    async abortMultipartUpload(
        asset: IStorageAssetReference,
        uploadId: string
    ): Promise<void> {
        try {
            await this.disks[asset.disk].abortMultipartUpload(
                asset.key,
                uploadId
            );
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async signedDownload(
        asset: IStorageAssetReference,
        { expiresInMs, filename }: IStorageSignedDownloadOptions
    ): Promise<IStorageSignedDownload> {
        const disk = this.disks[asset.disk];
        const name = filename ?? null;

        try {
            const url = await disk.signedUrl(asset.key, {
                expiresIn: expiresInMs,
                ...(name !== null && { filename: name }),
            });

            return { url, expiresInMs };
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async write(
        asset: IStorageAssetReference,
        body: Buffer,
        contentType: string
    ): Promise<IStorageAsset> {
        const disk = this.disks[asset.disk];
        try {
            const written = await disk.put(asset.key, body, {
                contentType,
                contentLength: body.length,
            });
            return this.toStoredAsset(asset.disk, written);
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    /** Streams the file to the same key on `disk`, overwriting any file there; the source stays in place; resolves `null` when the source is missing. */
    async copy(
        asset: IStorageAsset,
        disk: EnumStorageDisk
    ): Promise<IStorageAsset | null> {
        let body: Readable | null = null;
        try {
            const download = await this.disks[asset.disk].get(asset.key);
            body = download.body;
            const written = await this.disks[disk].put(asset.key, body, {
                contentType: asset.contentType,
                contentLength: download.size,
            });

            return this.toStoredAsset(disk, written);
        } catch (error: unknown) {
            if (error instanceof StorageFileNotFoundError) {
                return null;
            }

            throw this.toException(error);
        } finally {
            body?.destroy();
        }
    }

    async store(
        target: IStorageTarget,
        body: Buffer,
        extension: EnumFileExtension
    ): Promise<IStorageAsset> {
        const key = this.createKey(target.scopePrefix, extension);
        const { mediaType: contentType } = FileExtensionContract[extension];

        return this.write({ key, disk: target.disk }, body, contentType);
    }

    async delete(asset: IStorageAssetReference): Promise<void> {
        const disk = this.disks[asset.disk];

        try {
            await disk.delete(asset.key);
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async probe(disk: EnumStorageDisk): Promise<void> {
        const signal = AbortSignal.timeout(this.probeTimeoutInMs);

        try {
            await this.disks[disk].list({ limit: 1, signal });
        } catch (error: unknown) {
            if (signal.aborted) {
                throw new StorageUnavailableException(error);
            }

            throw this.toException(error);
        }
    }
}
