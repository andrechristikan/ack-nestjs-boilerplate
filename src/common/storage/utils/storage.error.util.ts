import { Injectable } from '@nestjs/common';
import {
    StorageBodyLengthError,
    StorageInvalidKeyError,
    StorageServiceError,
} from '@nestjs/storage';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { StorageThrottlingErrorCodes } from '@common/storage/constants/storage.constant';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';
import { StorageUnavailableException } from '@common/storage/exceptions/storage.unavailable.exception';

@Injectable()
export class StorageErrorUtil {
    private isOutage({ code, upstreamStatus }: StorageServiceError): boolean {
        if (StorageThrottlingErrorCodes.has(code)) {
            return false;
        }

        const status = upstreamStatus ?? null;

        return status === null || status >= 500;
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

        if (error instanceof StorageServiceError) {
            const isOutage = this.isOutage(error);
            if (isOutage) {
                return new StorageUnavailableException(error);
            }
        }

        return new AppUnknownException(error);
    }
}
