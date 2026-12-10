import type { Readable } from 'node:stream';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDisk, StorageDisk, uploadToDisk } from '@nestjs/storage';
import type {
    StorageSignedUrlRequest,
    StorageWriteResult,
    UploadStorageEngine,
} from '@nestjs/storage';
import Mime from 'mime';
import ms from 'ms';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import type {
    IStorageDisks,
    IStorageSignedDownload,
    IStorageSignedUpload,
    IStorageSignedUploadOptions,
    IStorageTarget,
    IStoredAsset,
    IStoredAssetReference,
} from '@common/storage/interfaces/storage.interface';
import type { StorageAssetResponseDto } from '@common/storage/dtos/response/storage.asset.response.dto';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';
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
        private readonly helperDateService: HelperDateService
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

    private toException(error: unknown): AppBaseException {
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

    private createKey(scopePrefix: string, contentType: string): string {
        const id = this.databaseUtil.createId();
        const extension = Mime.getExtension(contentType);
        if (!extension) {
            return `${scopePrefix}${id}`;
        }

        return `${scopePrefix}${id}.${extension}`;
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

    async stat(asset: IStoredAssetReference): Promise<IStoredAsset> {
        const disk = this.disks[asset.disk];
        try {
            const metadata = await disk.stat(asset.key);
            return this.toStoredAsset(asset.disk, metadata);
        } catch (error: unknown) {
            throw this.toException(error);
        }
    }

    async readBytes(
        asset: IStoredAssetReference,
        length: number
    ): Promise<Buffer> {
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
            throw this.toException(error);
        }
    }

    async createSignedUpload(
        { disk, scopePrefix }: IStorageTarget,
        { contentType, size }: IStorageSignedUploadOptions
    ): Promise<IStorageSignedUpload> {
        const key = this.createKey(scopePrefix, contentType);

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
            await disk.stat(asset.key);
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

    /** Streams the file to the same key on `disk`, overwriting any file there; the source stays in place. */
    async copy(
        asset: IStoredAsset,
        disk: EnumStorageDisk
    ): Promise<IStoredAsset> {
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
            throw this.toException(error);
        } finally {
            body?.destroy();
        }
    }

    async store(
        target: IStorageTarget,
        body: Buffer,
        contentType: string
    ): Promise<IStoredAsset> {
        const key = this.createKey(target.scopePrefix, contentType);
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

    createUploadEngine(
        target: IStorageTarget,
        contentTypes: readonly string[]
    ): UploadStorageEngine {
        const disk = this.disks[target.disk];

        return uploadToDisk({
            disk,
            contentTypes: [...contentTypes],
            key: file => {
                const id = this.databaseUtil.createId();

                return `${target.scopePrefix}${id}${file.extension}`;
            },
        });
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
