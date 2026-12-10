import type { IStorageDisks } from '@common/storage/interfaces/storage.interface';
import { StorageInitializationFailedException } from '@common/storage/exceptions/storage.initialization-failed.exception';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalDisk, S3Disk } from '@nestjs/storage';
import type {
    S3DiskOptions,
    StorageModuleOptions,
    StorageOptionsFactory,
} from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { EnumStorageDriver } from '@common/storage/enums/storage.enum';

@Injectable()
export class StorageDiskFactory implements StorageOptionsFactory {
    constructor(
        private readonly configService: ConfigService,
        private readonly helperStringService: HelperStringService
    ) {}

    private createLocalDisks(): IStorageDisks {
        const rootPath = this.configService.get<string>(
            'storage.local.rootPath'
        )!;
        const signingKey = this.configService.get<string>(
            'storage.local.signingKey'
        )!;
        const publicUrlPattern = this.configService.get<string>(
            'storage.local.publicUrlPattern'
        )!;
        const signedUrlPattern = this.configService.get<string>(
            'storage.local.signedUrlPattern'
        )!;
        const signedUploadUrlPattern = this.configService.get<string>(
            'storage.local.signedUploadUrlPattern'
        )!;
        const baseUrl = this.configService.get<string>(
            'storage.publicBaseUrl'
        )!;
        const globalPrefix =
            this.configService.get<string>('app.globalPrefix')!;

        const publicUrl = this.helperStringService.fillPattern(
            publicUrlPattern,
            { baseUrl, globalPrefix }
        );
        const signedBaseUrl = this.helperStringService.fillPattern(
            signedUrlPattern,
            { baseUrl, globalPrefix }
        );
        const signedUploadBaseUrl = this.helperStringService.fillPattern(
            signedUploadUrlPattern,
            { baseUrl, globalPrefix }
        );

        return {
            [EnumStorageDisk.public]: new LocalDisk({
                root: join(rootPath, EnumStorageDisk.public),
                publicUrl,
                signedUrls: {
                    baseUrl: signedUploadBaseUrl,
                    keys: [signingKey],
                },
            }),
            [EnumStorageDisk.private]: new LocalDisk({
                root: join(rootPath, EnumStorageDisk.private),
                signedUrls: { baseUrl: signedBaseUrl, keys: [signingKey] },
            }),
        };
    }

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
        const driver =
            this.configService.get<EnumStorageDriver>('storage.driver')!;

        try {
            let disks: IStorageDisks;
            if (driver === EnumStorageDriver.local) {
                disks = this.createLocalDisks();
            } else {
                disks = this.createS3Disks();
            }

            return { default: EnumStorageDisk.private, disks };
        } catch (error: unknown) {
            throw new StorageInitializationFailedException(error);
        }
    }
}
