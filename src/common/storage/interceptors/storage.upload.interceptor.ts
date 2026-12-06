import type { AppBaseException } from '@app/exceptions/app.base.exception';
import { RequestActorStoreKey } from '@common/request/constants/request.constant';
import {
    HttpException,
    Injectable,
    UnsupportedMediaTypeException,
} from '@nestjs/common';
import type {
    CallHandler,
    ExecutionContext,
    NestInterceptor,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { transformException } from '@nestjs/platform-express/multer/multer/multer.utils';
import type { StoredUpload } from '@nestjs/storage';
import type { Response } from 'express';
import multer from 'multer';
import { catchError, from, mergeMap, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { StorageContentTypeUtil } from '@common/storage/utils/storage.content-type.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import {
    StorageStoredUploadStoreKey,
    StorageUploadOptionsMetaKey,
} from '@common/storage/constants/storage.constant';
import { FileExtensionInvalidException } from '@common/file/exceptions/file.extension-invalid.exception';
import { FileRequiredException } from '@common/file/exceptions/file.required.exception';
import type {
    IStorageUploadSingleOptions,
    IStoredAsset,
} from '@common/storage/interfaces/storage.interface';
import type { IRequestApp } from '@common/request/interfaces/request.interface';

@Injectable()
export class StorageUploadInterceptor implements NestInterceptor {
    constructor(
        private readonly reflector: Reflector,
        private readonly configService: ConfigService,
        private readonly objectStorageService: ObjectStorageService,
        private readonly storageErrorUtil: StorageErrorUtil,
        private readonly storageContentTypeUtil: StorageContentTypeUtil,
        private readonly requestStoreService: RequestStoreService,
        private readonly helperStringService: HelperStringService
    ) {}

    private toPatternValues(): Record<string, string> {
        const userId =
            this.requestStoreService.get<string>(RequestActorStoreKey);
        if (userId === null) {
            return {};
        }

        return { userId };
    }

    private toException(error: unknown): AppBaseException | HttpException {
        if (error instanceof UnsupportedMediaTypeException) {
            return new FileExtensionInvalidException();
        }

        if (error instanceof HttpException) {
            return error;
        }

        const transformed: unknown = transformException(error as Error);
        if (transformed instanceof HttpException) {
            return transformed;
        }

        return this.storageErrorUtil.translate(error);
    }

    async intercept(
        context: ExecutionContext,
        next: CallHandler
    ): Promise<Observable<unknown>> {
        const handler = context.getHandler();
        const options = this.reflector.get<IStorageUploadSingleOptions>(
            StorageUploadOptionsMetaKey,
            handler
        );
        const maxSizeInBytes = this.configService.get<number>(
            options.maxSizeInBytesConfigKey
        )!;
        const http = context.switchToHttp();
        const request = http.getRequest<IRequestApp>();
        const response = http.getResponse<Response>();

        const scopePrefixPattern = this.configService.get<string>(
            options.scopePrefixPatternConfigKey
        )!;
        const patternValues = this.toPatternValues();
        const scopePrefix = this.helperStringService.fillPattern(
            scopePrefixPattern,
            patternValues
        );
        const contentTypes = this.storageContentTypeUtil.fromExtensions(
            options.extensions
        );
        const storage = this.objectStorageService.createUploadEngine(
            { visibility: options.visibility, scopePrefix },
            contentTypes
        );
        const upload = multer({
            storage,
            limits: { fileSize: maxSizeInBytes, files: 1 },
        }).single(options.fieldName);

        try {
            await new Promise<void>((resolve, reject) => {
                upload(request, response, (error: unknown) => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                });
            });
        } catch (error: unknown) {
            throw this.toException(error);
        }

        const file = request.file as StoredUpload | undefined;
        if (!file) {
            throw new FileRequiredException();
        }

        const asset: IStoredAsset = {
            key: file.key,
            visibility: options.visibility,
            contentType: file.contentType,
            size: file.size,
            etag: file.etag ?? null,
        };
        this.requestStoreService.set(StorageStoredUploadStoreKey, asset);

        return next.handle().pipe(
            catchError((error: unknown) => {
                const deletion = this.objectStorageService.deleteQuietly(asset);
                return from(deletion).pipe(
                    mergeMap(() => throwError(() => error))
                );
            })
        );
    }
}
