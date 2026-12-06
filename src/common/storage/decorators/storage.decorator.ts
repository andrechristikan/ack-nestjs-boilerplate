import {
    SetMetadata,
    UseGuards,
    UseInterceptors,
    applyDecorators,
    createParamDecorator,
} from '@nestjs/common';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { ClsServiceManager } from 'nestjs-cls';
import { StorageLocalDriverGuard } from '@common/storage/guards/storage.local-driver.guard';
import { StorageUploadInterceptor } from '@common/storage/interceptors/storage.upload.interceptor';
import { FileUploadErrorInterceptor } from '@common/file/interceptors/file.upload-error.interceptor';
import { FileUploadDocErrors } from '@common/file/constants/file.constant';
import { DocErrors } from '@common/doc/decorators/doc.decorator';
import {
    StorageStoredUploadStoreKey,
    StorageUploadOptionsMetaKey,
} from '@common/storage/constants/storage.constant';
import { RequestContextMissingException } from '@common/request/exceptions/request.context-missing.exception';
import type {
    IStorageUploadSingleOptions,
    IStoredAsset,
} from '@common/storage/interfaces/storage.interface';

/** @public */
export function StorageLocalDriverProtected(): ClassDecorator &
    MethodDecorator {
    return applyDecorators(UseGuards(StorageLocalDriverGuard));
}

/** @public */
export function StorageUploadSingle(
    options: IStorageUploadSingleOptions
): MethodDecorator {
    return applyDecorators(
        SetMetadata(StorageUploadOptionsMetaKey, options),
        ApiConsumes('multipart/form-data'),
        ApiBody({
            schema: {
                type: 'object',
                properties: {
                    [options.fieldName]: { type: 'string', format: 'binary' },
                },
            },
        }),
        DocErrors(...FileUploadDocErrors),
        UseInterceptors(FileUploadErrorInterceptor, StorageUploadInterceptor)
    );
}

/** @public */
export const StoredUpload = createParamDecorator((): IStoredAsset => {
    const asset = ClsServiceManager.getClsService().get<
        IStoredAsset | undefined
    >(StorageStoredUploadStoreKey);
    if (asset === undefined || asset === null) {
        throw new RequestContextMissingException(StorageStoredUploadStoreKey);
    }

    return asset;
});
