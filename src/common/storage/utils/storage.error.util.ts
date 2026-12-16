import { Injectable } from '@nestjs/common';
import {
    StorageBodyLengthError,
    StorageInvalidKeyError,
    StorageServiceError,
    StorageSignedUrlError,
} from '@nestjs/storage';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { StorageThrottlingErrorCodes } from '@common/storage/constants/storage.constant';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';
import { StorageSignedRequestInvalidException } from '@common/storage/exceptions/storage.signed-request-invalid.exception';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';

@Injectable()
export class StorageErrorUtil {
    private isOutage({ code, upstreamStatus }: StorageServiceError): boolean {
        if (StorageThrottlingErrorCodes.has(code)) {
            return false;
        }

        return upstreamStatus === undefined || upstreamStatus >= 500;
    }

    translate(error: unknown): AppBaseException {
        if (error instanceof AppBaseException) {
            return error;
        }

        if (error instanceof StorageInvalidKeyError) {
            return new StorageKeyInvalidException();
        }

        if (error instanceof StorageBodyLengthError) {
            return new StorageSizeInvalidException();
        }

        if (error instanceof StorageSignedUrlError) {
            return new StorageSignedRequestInvalidException();
        }

        if (error instanceof StorageServiceError) {
            const isOutage = this.isOutage(error);
            if (isOutage) {
                return new StorageServiceUnavailableException(error);
            }
        }

        return new AppUnknownException(error);
    }
}
