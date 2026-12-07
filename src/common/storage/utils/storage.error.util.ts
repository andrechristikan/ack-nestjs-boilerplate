import { Injectable } from '@nestjs/common';
import {
    StorageBodyLengthError,
    StorageError,
    StorageFileNotFoundError,
    StorageInvalidKeyError,
} from '@nestjs/storage';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { StorageObjectNotFoundException } from '@common/storage/exceptions/storage.object-not-found.exception';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';

@Injectable()
export class StorageErrorUtil {
    translate(error: unknown): AppBaseException {
        if (error instanceof AppBaseException) {
            return error;
        }

        if (error instanceof StorageFileNotFoundError) {
            return new StorageObjectNotFoundException();
        }

        if (error instanceof StorageInvalidKeyError) {
            return new StorageKeyInvalidException();
        }

        if (error instanceof StorageBodyLengthError) {
            return new StorageSizeInvalidException();
        }

        if (error instanceof StorageError) {
            return new StorageServiceUnavailableException(error);
        }

        return new AppUnknownException(error);
    }
}
