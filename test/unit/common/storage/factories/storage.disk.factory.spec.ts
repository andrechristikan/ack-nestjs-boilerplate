import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { stubConfigValues } from '@test/unit/helpers/test.unit.config.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import type { MockProxy } from 'vitest-mock-extended';
import { S3Disk } from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { StorageDiskFactory } from '@common/storage/factories/storage.disk.factory';
import { StorageInitializationFailedException } from '@common/storage/exceptions/storage.initialization-failed.exception';

vi.mock('@nestjs/storage', async importOriginal => ({
    ...(await importOriginal<typeof import('@nestjs/storage')>()),
    S3Disk: vi.fn(),
}));

describe('StorageDiskFactory', () => {
    let configService: MockProxy<ConfigService>;
    let factory: StorageDiskFactory;

    const baseConfig: Record<string, unknown> = {
        'storage.publicBaseUrl': 'https://ack-public.s3.amazonaws.com',
        'storage.endpoint': null,
        'storage.region': 'ap-southeast-3',
        'storage.accessKeyId': 'access-key-id',
        'storage.secretAccessKey': 'secret-access-key',
        'storage.publicBucket': 'ack-public',
        'storage.privateBucket': 'ack-private',
        'storage.requestTimeoutInMs': 30000,
        'storage.maxAttempts': 3,
    };

    beforeEach(async () => {
        vi.resetAllMocks();
        configService = buildConfigService(baseConfig);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                StorageDiskFactory,
                { provide: ConfigService, useValue: configService },
            ],
        }).compile();

        factory = module.get(StorageDiskFactory);
    });

    describe('createStorageOptions', () => {
        it('wraps a foreign error raised during disk initialization', () => {
            stubConfigValues(configService, baseConfig);
            const rawError = new Error('bucket is required');
            vi.mocked(S3Disk).mockImplementation(function () {
                throw rawError;
            });

            expect(() => factory.createStorageOptions()).toThrow(
                StorageInitializationFailedException
            );
            expect(() => factory.createStorageOptions()).toThrow(
                expect.objectContaining({
                    description: 'Failed to initialize storage disks',
                    rawError,
                })
            );
        });

        it('builds two disks with explicit credentials and the public URL on the public bucket only', () => {
            const result = factory.createStorageOptions();

            const common = {
                region: 'ap-southeast-3',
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
            expect(result.default).toBe(EnumStorageDisk.private);
            expect(Object.keys(result.disks ?? {}).sort()).toEqual([
                EnumStorageDisk.private,
                EnumStorageDisk.public,
            ]);
        });

        it('passes no endpoint and no path style when the endpoint is null', () => {
            factory.createStorageOptions();

            expect(S3Disk).toHaveBeenCalledTimes(2);
            expect(S3Disk).not.toHaveBeenCalledWith(
                expect.objectContaining({ endpoint: expect.anything() })
            );
            expect(S3Disk).not.toHaveBeenCalledWith(
                expect.objectContaining({ forcePathStyle: expect.anything() })
            );
        });

        it('passes the endpoint and path style together on both disks when the endpoint is set', () => {
            stubConfigValues(configService, {
                ...baseConfig,
                'storage.endpoint':
                    'https://account-id.r2.cloudflarestorage.com',
                'storage.region': 'auto',
            });

            factory.createStorageOptions();

            const endpoint = {
                endpoint: 'https://account-id.r2.cloudflarestorage.com',
                forcePathStyle: true,
                region: 'auto',
            };
            expect(S3Disk).toHaveBeenCalledTimes(2);
            expect(S3Disk).toHaveBeenCalledWith(
                expect.objectContaining({ ...endpoint, bucket: 'ack-public' })
            );
            expect(S3Disk).toHaveBeenCalledWith(
                expect.objectContaining({ ...endpoint, bucket: 'ack-private' })
            );
        });
    });
});
