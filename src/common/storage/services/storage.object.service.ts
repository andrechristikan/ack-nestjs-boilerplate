import type { Readable } from 'node:stream';
import {
    BadRequestException,
    ForbiddenException,
    HttpException,
    HttpStatus,
    Injectable,
    Logger,
} from '@nestjs/common';
import type { StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import {
    InjectDisk,
    S3Disk,
    StorageDisk,
    StorageFileNotFoundError,
    StorageMultipartUploadError,
    receiveSignedUpload,
    serveFile,
    serveSignedUrl,
} from '@nestjs/storage';
import type {
    StorageSignedUrlRequest,
    StorageWriteResult,
} from '@nestjs/storage';
import ms from 'ms';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { FileSniffSizeInBytes } from '@common/file/constants/file.constant';
import { FileExtensionContract } from '@common/file/contracts/file.extension.contract';
import type { EnumFileExtension } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import {
    EnumStorageConfirmRefusal,
    EnumStorageConfirmStatus,
} from '@common/storage/enums/storage.enum';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import type {
    IStorageConfirm,
    IStorageDisks,
    IStorageMultipartDeclaration,
    IStorageMultipartPart,
    IStorageMultipartUpload,
    IStorageSignedDownload,
    IStorageSignedUpload,
    IStorageSignedUploadOptions,
    IStorageTarget,
    IStoredAsset,
    IStoredAssetReference,
} from '@common/storage/interfaces/storage.interface';
import type { StorageAssetResponseDto } from '@common/storage/dtos/response/storage.asset.response.dto';
import { StorageMultipartUnsupportedException } from '@common/storage/exceptions/storage.multipart-unsupported.exception';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';
import { StorageSignedRequestInvalidException } from '@common/storage/exceptions/storage.signed-request-invalid.exception';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';
import { StorageMultipartPartCountExceededException } from '@common/storage/exceptions/storage.multipart-part-count-exceeded.exception';
import { StorageMultipartPartNumberInvalidException } from '@common/storage/exceptions/storage.multipart-part-number-invalid.exception';
import { StorageMultipartPartsInvalidException } from '@common/storage/exceptions/storage.multipart-parts-invalid.exception';
import { StorageMultipartPartSizeInvalidException } from '@common/storage/exceptions/storage.multipart-part-size-invalid.exception';
import {
    StorageMultipartMaxPartCount,
    StorageMultipartMinPartSizeInBytes,
    StoragePublicCacheControl,
} from '@common/storage/constants/storage.constant';
import { AppBaseException } from '@app/exceptions/app.base.exception';

@Injectable()
export class ObjectStorageService {
    private readonly logger = new Logger(ObjectStorageService.name);

    private readonly signedUploadExpiresInMs: number;
    private readonly signedDownloadExpiresInMs: number;
    private readonly probeTimeoutInMs: number;
    private readonly disks: IStorageDisks;

    constructor(
        @InjectDisk(EnumStorageDisk.public)
        private readonly publicDisk: StorageDisk,
        @InjectDisk(EnumStorageDisk.private)
        private readonly privateDisk: StorageDisk,
        private readonly configService: ConfigService,
        private readonly databaseUtil: DatabaseUtil,
        private readonly storageErrorUtil: StorageErrorUtil,
        private readonly helperDateService: HelperDateService,
        private readonly fileService: FileService
    ) {
        this.signedUploadExpiresInMs = this.configService.get<number>(
            'storage.signedUpload.expiresInMs'
        )!;
        this.signedDownloadExpiresInMs = this.configService.get<number>(
            'storage.signedDownload.expiresInMs'
        )!;
        this.probeTimeoutInMs = this.configService.get<number>(
            'storage.probeTimeoutInMs'
        )!;
        this.disks = {
            [EnumStorageDisk.public]: this.publicDisk,
            [EnumStorageDisk.private]: this.privateDisk,
        };
    }

    private toException(error: unknown): AppBaseException | HttpException {
        if (error instanceof ForbiddenException) {
            return new StorageSignedRequestInvalidException();
        }

        if (error instanceof HttpException) {
            return error;
        }

        return this.storageErrorUtil.translate(error);
    }

    private isPublic(disk: EnumStorageDisk): boolean {
        return disk === EnumStorageDisk.public;
    }

    private toStoredAsset(
        disk: EnumStorageDisk,
        result: StorageWriteResult
    ): IStoredAsset {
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

    private toS3Disk(disk: EnumStorageDisk): S3Disk {
        const storageDisk = this.disks[disk];
        if (!(storageDisk instanceof S3Disk)) {
            throw new StorageMultipartUnsupportedException();
        }

        return storageDisk;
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

    toAssetResponse(asset: IStoredAsset): StorageAssetResponseDto;
    toAssetResponse(asset: IStoredAsset | null): StorageAssetResponseDto | null;
    toAssetResponse(
        asset: IStoredAsset | null
    ): StorageAssetResponseDto | null {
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
    async stat(asset: IStoredAssetReference): Promise<IStoredAsset | null> {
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
        asset: IStoredAssetReference,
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
        asset: IStoredAssetReference,
        extension: EnumFileExtension,
        maxSizeInBytes: number
    ): Promise<IStorageConfirm> {
        // Sequential by design: cheap check before the external work it guards
        const stored = await this.stat(asset);
        if (stored === null) {
            return { status: EnumStorageConfirmRefusal.missing };
        }

        if (stored.size === 0) {
            return { status: EnumStorageConfirmRefusal.empty };
        }

        if (stored.size > maxSizeInBytes) {
            return { status: EnumStorageConfirmRefusal.tooLarge };
        }

        const { isText } = FileExtensionContract[extension];
        const head = await this.readBytes(
            asset,
            isText ? stored.size : FileSniffSizeInBytes
        );
        if (head === null) {
            return { status: EnumStorageConfirmRefusal.missing };
        }

        const isContentValid = await this.fileService.isContentOfExtension(
            head,
            extension
        );
        if (!isContentValid) {
            return { status: EnumStorageConfirmRefusal.invalidContent };
        }

        return {
            status: EnumStorageConfirmStatus.confirmed,
            asset: stored,
            body: isText ? head : null,
        };
    }

    async createSignedUpload(
        { disk, scopePrefix }: IStorageTarget,
        { extension, size }: IStorageSignedUploadOptions
    ): Promise<IStorageSignedUpload> {
        const key = this.createKey(scopePrefix, extension);
        const { mediaType: contentType } = FileExtensionContract[extension];

        try {
            const signed = await this.disks[disk].signedUpload(key, {
                contentType,
                contentLength: size,
                expiresIn: this.signedUploadExpiresInMs,
            });

            return { key, ...signed };
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    /** Throws `StorageMultipartUnsupportedException` on a local disk; the caller checks its own size cap first. */
    async startMultipartUpload(
        { disk, scopePrefix }: IStorageTarget,
        declaration: IStorageMultipartDeclaration
    ): Promise<IStorageMultipartUpload> {
        const s3Disk = this.toS3Disk(disk);
        this.validateMultipartDeclaration(declaration);
        const key = this.createKey(scopePrefix, declaration.extension);
        const { mediaType: contentType } =
            FileExtensionContract[declaration.extension];

        try {
            return await s3Disk.createMultipartUpload(key, { contentType });
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async signMultipartPart(
        asset: IStoredAssetReference,
        uploadId: string,
        partNumber: number,
        declaration: IStorageMultipartDeclaration
    ): Promise<IStorageSignedUpload> {
        const s3Disk = this.toS3Disk(asset.disk);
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
            const signed = await s3Disk.signedUploadPart(
                asset.key,
                uploadId,
                partNumber,
                { contentLength, expiresIn: this.signedUploadExpiresInMs }
            );

            return { key: asset.key, ...signed };
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    /** Resolves `null` when the upload is gone. */
    async listMultipartParts(
        asset: IStoredAssetReference,
        uploadId: string
    ): Promise<IStorageMultipartPart[] | null> {
        const s3Disk = this.toS3Disk(asset.disk);

        try {
            const parts = await s3Disk.listUploadedParts(asset.key, uploadId);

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
        asset: IStoredAssetReference,
        uploadId: string,
        declaration: IStorageMultipartDeclaration,
        maxSizeInBytes: number
    ): Promise<IStorageConfirm> {
        const s3Disk = this.toS3Disk(asset.disk);
        const partCount = this.validateMultipartDeclaration(declaration);
        const parts = await this.listMultipartParts(asset, uploadId);
        if (parts === null) {
            return { status: EnumStorageConfirmRefusal.missing };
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
            await s3Disk.completeMultipartUpload(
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
        asset: IStoredAssetReference,
        uploadId: string
    ): Promise<void> {
        const s3Disk = this.toS3Disk(asset.disk);

        try {
            await s3Disk.abortMultipartUpload(asset.key, uploadId);
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async signedDownload(
        asset: IStoredAssetReference,
        {
            expiresIn = this.signedDownloadExpiresInMs,
            ...options
        }: StorageSignedUrlRequest = {}
    ): Promise<IStorageSignedDownload> {
        const disk = this.disks[asset.disk];
        const now = this.helperDateService.now();
        const lifetime = this.helperDateService.createDuration({
            milliseconds:
                typeof expiresIn === 'number' ? expiresIn : ms(expiresIn),
        });
        const expiresAt = this.helperDateService.forward(now, lifetime);

        try {
            const url = await disk.signedUrl(asset.key, {
                ...options,
                expiresIn,
            });

            return { url, expiresAt };
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async write(
        asset: IStoredAssetReference,
        body: Buffer,
        contentType: string
    ): Promise<IStoredAsset> {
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
        asset: IStoredAsset,
        disk: EnumStorageDisk
    ): Promise<IStoredAsset | null> {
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
    ): Promise<IStoredAsset> {
        const key = this.createKey(target.scopePrefix, extension);
        const { mediaType: contentType } = FileExtensionContract[extension];
        try {
            const asset = await this.write(
                { key, disk: target.disk },
                body,
                contentType
            );
            return asset;
        } catch (error: unknown) {
            await this.deleteQuietly({ key, disk: target.disk });
            throw this.toException(error);
        }
    }

    async delete(asset: IStoredAssetReference): Promise<void> {
        const disk = this.disks[asset.disk];

        try {
            await disk.delete(asset.key);
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async deleteQuietly({ key, disk }: IStoredAssetReference): Promise<void> {
        const storageDisk = this.disks[disk];

        try {
            await storageDisk.delete(key);
        } catch (error: unknown) {
            this.logger.error(
                error,
                `Failed to delete ${disk} storage object ${key}`
            );
        }
    }

    async servePublic(
        key: string,
        req: Request,
        res: Response
    ): Promise<StreamableFile | undefined> {
        try {
            return await serveFile(this.publicDisk, key, {
                req,
                res,
                disposition: 'inline',
                cacheControl: StoragePublicCacheControl,
            });
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async serveSigned(
        disk: EnumStorageDisk,
        req: Request,
        res: Response
    ): Promise<StreamableFile | undefined> {
        try {
            return await serveSignedUrl(this.disks[disk], { req, res });
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async receiveSigned(
        disk: EnumStorageDisk,
        req: Request,
        res: Response
    ): Promise<void> {
        try {
            await receiveSignedUpload(this.disks[disk], { req, res });
        } catch (error: unknown) {
            if (error instanceof BadRequestException) {
                throw new StorageSizeInvalidException();
            }

            throw this.toException(error);
        }
    }

    async probe(disk: EnumStorageDisk): Promise<void> {
        const storageDisk = this.disks[disk];
        const controller = new AbortController();
        let timer: NodeJS.Timeout | undefined;
        const timeout = new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
                const exception = new StorageServiceUnavailableException(
                    new Error(`${disk} storage probe timed out`)
                );
                controller.abort(exception);
                reject(exception);
            }, this.probeTimeoutInMs);
        });

        try {
            await Promise.race([
                storageDisk.list({ limit: 1, signal: controller.signal }),
                timeout,
            ]);
        } catch (error: unknown) {
            if (error instanceof StorageServiceUnavailableException) {
                throw error;
            }

            throw this.toException(error);
        } finally {
            clearTimeout(timer);
        }
    }
}
