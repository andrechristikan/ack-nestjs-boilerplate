import { extractStorageUploadFactory } from '@test/unit/helpers/test.unit.storage.helper';
import 'reflect-metadata';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { ClsServiceManager } from 'nestjs-cls';
import type { ClsService } from 'nestjs-cls';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { StorageUploadSingle } from '@common/storage/decorators/storage.decorator';
import {
    StorageStoredUploadStoreKey,
    StorageUploadOptionsMetaKey,
} from '@common/storage/constants/storage.constant';
import { StorageUploadInterceptor } from '@common/storage/interceptors/storage.upload.interceptor';
import { FileUploadErrorInterceptor } from '@common/file/interceptors/file.upload-error.interceptor';
import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import { RequestContextMissingException } from '@common/request/exceptions/request.context-missing.exception';
import type {
    IStorageUploadSingleOptions,
    IStoredAsset,
} from '@common/storage/interfaces/storage.interface';

vi.mock('nestjs-cls', async importOriginal => ({
    ...(await importOriginal<typeof import('nestjs-cls')>()),
    ClsServiceManager: {
        getClsService: vi.fn(),
    },
}));

describe('storage.decorator', () => {
    describe('StorageUploadSingle', () => {
        it('stores the route options and runs the upload interceptor inside the file error interceptor', () => {
            const options: IStorageUploadSingleOptions = {
                fieldName: 'photo',
                disk: EnumStorageDisk.public,
                scopePrefixPatternConfigKey: 'user.photo.scopePrefixPattern',
                maxSizeInBytesConfigKey: 'user.photo.maxSizeInBytes',
                extensions: [EnumFileExtensionImage.png],
            };
            const handler = vi.fn();

            StorageUploadSingle(options)({}, 'handler', { value: handler });

            expect(
                Reflect.getMetadata(StorageUploadOptionsMetaKey, handler)
            ).toBe(options);
            expect(Reflect.getMetadata(INTERCEPTORS_METADATA, handler)).toEqual(
                [FileUploadErrorInterceptor, StorageUploadInterceptor]
            );
        });
    });

    describe('StoredUpload', () => {
        const clsService: MockProxy<ClsService> = mock<ClsService>();

        beforeEach(() => {
            vi.resetAllMocks();
            vi.mocked(ClsServiceManager.getClsService).mockReturnValue(
                clsService
            );
        });

        it('returns the asset the upload interceptor stored', () => {
            const asset: IStoredAsset = {
                key: 'users/user-1/profile/upload-1.png',
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                size: 64,
                etag: '"etag-1"',
            };
            clsService.get.mockReturnValue(asset);

            const result = extractStorageUploadFactory()(undefined, {});

            expect(result).toBe(asset);
            expect(clsService.get).toHaveBeenCalledWith(
                StorageStoredUploadStoreKey
            );
        });

        it('throws RequestContextMissingException when no asset was stored', () => {
            clsService.get.mockReturnValue(undefined);

            expect(() => extractStorageUploadFactory()(undefined, {})).toThrow(
                RequestContextMissingException
            );
        });
    });
});
