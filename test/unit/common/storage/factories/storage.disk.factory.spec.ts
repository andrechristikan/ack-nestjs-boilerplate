import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { stubConfigValues } from '@test/unit/helpers/test.unit.config.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { LocalDisk, S3Disk } from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { StorageDiskFactory } from '@common/storage/factories/storage.disk.factory';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { EnumStorageDriver } from '@common/storage/enums/storage.enum';

vi.mock('@nestjs/storage', async importOriginal => ({
    ...(await importOriginal<typeof import('@nestjs/storage')>()),
    LocalDisk: vi.fn(),
    S3Disk: vi.fn(),
}));

describe('StorageDiskFactory', () => {
    const configService = buildConfigService({});
    const helperStringService = new HelperStringService();
    let factory: StorageDiskFactory;

    const signingKey = 'k'.repeat(64);
    const baseConfig: Record<string, unknown> = {
        'app.globalPrefix': '/api',
        'storage.driver': EnumStorageDriver.s3,
        'storage.publicBaseUrl': 'https://ack-public.s3.amazonaws.com',
        'storage.local.rootPath': './storage-data',
        'storage.local.signingKey': signingKey,
        'storage.local.publicUrlPattern':
            '{baseUrl}{globalPrefix}/storage/public',
        'storage.local.signedUrlPattern':
            '{baseUrl}{globalPrefix}/storage/private',
        'storage.local.signedUploadUrlPattern':
            '{baseUrl}{globalPrefix}/storage/upload',
        'storage.s3.endpoint': null,
        'storage.s3.region': 'ap-southeast-3',
        'storage.s3.accessKeyId': 'access-key-id',
        'storage.s3.secretAccessKey': 'secret-access-key',
        'storage.s3.forcePathStyle': false,
        'storage.s3.publicBucket': 'ack-public',
        'storage.s3.privateBucket': 'ack-private',
        'storage.s3.requestTimeoutInMs': 30000,
        'storage.s3.maxAttempts': 3,
    };

    beforeEach(async () => {
        vi.resetAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                StorageDiskFactory,
                { provide: ConfigService, useValue: configService },
                { provide: HelperStringService, useValue: helperStringService },
            ],
        }).compile();

        factory = module.get(StorageDiskFactory);
    });

    describe('createStorageOptions', () => {
        it('wraps a foreign error raised during disk initialization', () => {
            stubConfigValues(configService, baseConfig);
            const rawError = new Error('bucket is required');
            vi.mocked(S3Disk).mockImplementationOnce(function () {
                throw rawError;
            });

            expect(() => factory.createStorageOptions()).toThrow(
                expect.objectContaining({
                    description: 'Failed to initialize storage disks',
                    rawError,
                })
            );
        });

        it('wraps a foreign error raised while building the local disks', () => {
            stubConfigValues(configService, {
                ...baseConfig,
                'storage.driver': EnumStorageDriver.local,
            });
            const rawError = new Error('root is not writable');
            vi.mocked(LocalDisk).mockImplementationOnce(function () {
                throw rawError;
            });

            expect(() => factory.createStorageOptions()).toThrow(
                expect.objectContaining({
                    description: 'Failed to initialize storage disks',
                    rawError,
                })
            );
            expect(S3Disk).not.toHaveBeenCalled();
        });

        it('builds two local disks under the root, both signing with the one signing key', () => {
            stubConfigValues(configService, {
                ...baseConfig,
                'storage.driver': EnumStorageDriver.local,
                'storage.publicBaseUrl': 'http://localhost:3000',
            });

            const result = factory.createStorageOptions();

            expect(LocalDisk).toHaveBeenCalledTimes(2);
            expect(LocalDisk).toHaveBeenCalledWith({
                root: 'storage-data/public',
                publicUrl: 'http://localhost:3000/api/storage/public',
                signedUrls: {
                    baseUrl: 'http://localhost:3000/api/storage/upload',
                    keys: [signingKey],
                },
            });
            expect(LocalDisk).toHaveBeenCalledWith({
                root: 'storage-data/private',
                signedUrls: {
                    baseUrl: 'http://localhost:3000/api/storage/private',
                    keys: [signingKey],
                },
            });
            expect(S3Disk).not.toHaveBeenCalled();
            expect(result.default).toBe(EnumStorageDisk.private);
            expect(Object.keys(result.disks ?? {}).sort()).toEqual([
                EnumStorageDisk.private,
                EnumStorageDisk.public,
            ]);
        });

        it('builds two S3 disks with explicit credentials and the public URL on the public bucket only', () => {
            stubConfigValues(configService, baseConfig);

            const result = factory.createStorageOptions();

            const common = {
                region: 'ap-southeast-3',
                forcePathStyle: false,
                credentials: {
                    accessKeyId: 'access-key-id',
                    secretAccessKey: 'secret-access-key',
                },
                timeout: 30000,
                retry: 3,
            };
            expect(S3Disk).toHaveBeenCalledTimes(2);
            expect(S3Disk).toHaveBeenCalledWith({
                ...common,
                bucket: 'ack-public',
                publicUrl: 'https://ack-public.s3.amazonaws.com',
            });
            expect(S3Disk).toHaveBeenCalledWith({
                ...common,
                bucket: 'ack-private',
            });
            expect(LocalDisk).not.toHaveBeenCalled();
            expect(result.default).toBe(EnumStorageDisk.private);
            expect(Object.keys(result.disks ?? {}).sort()).toEqual([
                EnumStorageDisk.private,
                EnumStorageDisk.public,
            ]);
        });

        it('passes the endpoint, region and path style through for an S3-compatible store', () => {
            stubConfigValues(configService, {
                ...baseConfig,
                'storage.s3.endpoint':
                    'https://account-id.r2.cloudflarestorage.com',
                'storage.s3.region': 'auto',
                'storage.s3.forcePathStyle': true,
            });

            factory.createStorageOptions();

            expect(S3Disk).toHaveBeenCalledWith(
                expect.objectContaining({
                    bucket: 'ack-private',
                    endpoint: 'https://account-id.r2.cloudflarestorage.com',
                    region: 'auto',
                    forcePathStyle: true,
                })
            );
        });
    });
});
