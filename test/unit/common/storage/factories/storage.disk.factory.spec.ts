import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { stubConfigValues } from '@test/unit/helpers/test.unit.config.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { S3Disk } from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { StorageDiskFactory } from '@common/storage/factories/storage.disk.factory';

vi.mock('@nestjs/storage', async importOriginal => ({
    ...(await importOriginal<typeof import('@nestjs/storage')>()),
    S3Disk: vi.fn(),
}));

describe('StorageDiskFactory', () => {
    const configService = buildConfigService({});
    let factory: StorageDiskFactory;

    const baseConfig: Record<string, unknown> = {
        'storage.publicBaseUrl': 'https://ack-public.s3.amazonaws.com',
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
