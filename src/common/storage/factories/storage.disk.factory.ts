import type { IStorageS3DiskOptions } from '@common/storage/interfaces/storage.interface';
import { StorageInitializationFailedException } from '@common/storage/exceptions/storage.initialization-failed.exception';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalDisk, S3Disk } from '@nestjs/storage';
import type {
    StorageDisk,
    StorageModuleOptions,
    StorageOptionsFactory,
} from '@nestjs/storage';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { EnumStorageDriver } from '@common/storage/enums/storage.enum';

@Injectable()
export class StorageDiskFactory implements StorageOptionsFactory {
    constructor(
        private readonly configService: ConfigService,
        private readonly helperStringService: HelperStringService
    ) {}

    private createLocalDisks(): Record<string, StorageDisk> {
        const rootPath = this.configService.get<string>(
            'storage.local.rootPath'
        )!;
        const signingKeys = this.configService.get<string[]>(
            'storage.local.signingKeys'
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
        const publicRoot = join(rootPath, EnumStorageVisibility.public);
        const privateRoot = join(rootPath, EnumStorageVisibility.private);

        return {
            [EnumStorageVisibility.public]: new LocalDisk({
                root: publicRoot,
                publicUrl,
                signedUrls: { baseUrl: signedUploadBaseUrl, keys: signingKeys },
            }),
            [EnumStorageVisibility.private]: new LocalDisk({
                root: privateRoot,
                signedUrls: { baseUrl: signedBaseUrl, keys: signingKeys },
            }),
        };
    }

    private createS3Disks(): Record<string, StorageDisk> {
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

        const options: IStorageS3DiskOptions = {
            region,
            ...(endpoint !== null && endpoint !== undefined && { endpoint }),
            forcePathStyle,
            credentials: { accessKeyId, secretAccessKey },
            timeout,
            retry,
        };

        return {
            [EnumStorageVisibility.public]: new S3Disk({
                ...options,
                bucket: publicBucket,
                publicUrl,
            }),
            [EnumStorageVisibility.private]: new S3Disk({
                ...options,
                bucket: privateBucket,
            }),
        };
    }

    createStorageOptions(): StorageModuleOptions {
        const driver =
            this.configService.get<EnumStorageDriver>('storage.driver')!;

        try {
            let disks: Record<string, StorageDisk>;
            if (driver === EnumStorageDriver.local) {
                disks = this.createLocalDisks();
            } else {
                disks = this.createS3Disks();
            }

            return { default: EnumStorageVisibility.private, disks };
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }
            throw new StorageInitializationFailedException(error);
        }
    }
}
