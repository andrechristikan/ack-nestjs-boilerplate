import type { IStorageDisks } from '@common/storage/interfaces/storage.interface';
import { StorageInitializationFailedException } from '@common/storage/exceptions/storage.initialization-failed.exception';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Disk } from '@nestjs/storage';
import type {
    S3DiskOptions,
    StorageModuleOptions,
    StorageOptionsFactory,
} from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';

@Injectable()
export class StorageDiskFactory implements StorageOptionsFactory {
    constructor(private readonly configService: ConfigService) {}

    private createDisks(): IStorageDisks {
        const storageEndpoint = this.configService.get<string | null>(
            'storage.endpoint'
        );
        const endpoint = storageEndpoint ?? null;
        const region = this.configService.get<string>('storage.region')!;
        const accessKeyId = this.configService.get<string>(
            'storage.accessKeyId'
        )!;
        const secretAccessKey = this.configService.get<string>(
            'storage.secretAccessKey'
        )!;
        const publicBucket = this.configService.get<string>(
            'storage.publicBucket'
        )!;
        const privateBucket = this.configService.get<string>(
            'storage.privateBucket'
        )!;
        const publicBaseUrl = this.configService.get<string>(
            'storage.publicBaseUrl'
        )!;
        const requestTimeoutInMs = this.configService.get<number>(
            'storage.requestTimeoutInMs'
        )!;
        const maxAttempts = this.configService.get<number>(
            'storage.maxAttempts'
        )!;

        const options: S3DiskOptions = {
            bucket: privateBucket,
            region,
            ...(endpoint !== null && { endpoint, forcePathStyle: true }),
            credentials: { accessKeyId, secretAccessKey },
            timeout: requestTimeoutInMs,
            retry: maxAttempts,
        };

        return {
            [EnumStorageDisk.public]: new S3Disk({
                ...options,
                bucket: publicBucket,
                publicUrl: publicBaseUrl,
            }),
            [EnumStorageDisk.private]: new S3Disk(options),
        };
    }

    createStorageOptions(): StorageModuleOptions {
        try {
            const disks = this.createDisks();

            return { default: EnumStorageDisk.private, disks };
        } catch (error: unknown) {
            throw new StorageInitializationFailedException(error);
        }
    }
}
