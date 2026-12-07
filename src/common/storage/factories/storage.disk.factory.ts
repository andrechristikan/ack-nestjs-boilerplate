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

    private createS3Disks(): IStorageDisks {
        const endpoint = this.configService.get<string | null>(
            'storage.s3.endpoint'
        );
        const publicBucket = this.configService.get<string>(
            'storage.s3.publicBucket'
        )!;
        const privateBucket = this.configService.get<string>(
            'storage.s3.privateBucket'
        )!;
        const publicUrl = this.configService.get<string>(
            'storage.publicBaseUrl'
        )!;
        const region = this.configService.get<string>('storage.s3.region')!;
        const forcePathStyle = this.configService.get<boolean>(
            'storage.s3.forcePathStyle'
        )!;
        const accessKeyId = this.configService.get<string>(
            'storage.s3.accessKeyId'
        )!;
        const secretAccessKey = this.configService.get<string>(
            'storage.s3.secretAccessKey'
        )!;
        const timeout = this.configService.get<number>(
            'storage.s3.requestTimeoutInMs'
        )!;
        const retry = this.configService.get<number>('storage.s3.maxAttempts')!;

        const options: S3DiskOptions = {
            bucket: privateBucket,
            region,
            ...(endpoint !== null && endpoint !== undefined && { endpoint }),
            forcePathStyle,
            credentials: { accessKeyId, secretAccessKey },
            timeout,
            retry,
        };

        return {
            [EnumStorageDisk.public]: new S3Disk({
                ...options,
                bucket: publicBucket,
                publicUrl,
            }),
            [EnumStorageDisk.private]: new S3Disk(options),
        };
    }

    createStorageOptions(): StorageModuleOptions {
        try {
            const disks = this.createS3Disks();

            return { default: EnumStorageDisk.private, disks };
        } catch (error: unknown) {
            throw new StorageInitializationFailedException(error);
        }
    }
}
