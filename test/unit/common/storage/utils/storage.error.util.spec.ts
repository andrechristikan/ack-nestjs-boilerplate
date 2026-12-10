import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { HttpStatus } from '@nestjs/common';
import {
    StorageBodyLengthError,
    StorageError,
    StorageFileNotFoundError,
    StorageInvalidKeyError,
    StorageKeyConflictError,
    StorageMultipartUploadError,
    StorageRangeNotSatisfiableError,
    StorageServiceError,
    StorageSignedUrlError,
} from '@nestjs/storage';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';
import { StorageSignedRequestInvalidException } from '@common/storage/exceptions/storage.signed-request-invalid.exception';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

describe('StorageErrorUtil', () => {
    let util: StorageErrorUtil;

    beforeEach(async () => {
        vi.resetAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [StorageErrorUtil],
        }).compile();

        util = module.get(StorageErrorUtil);
    });

    describe('translate', () => {
        it('maps StorageInvalidKeyError onto StorageKeyInvalidException', () => {
            const result = util.translate(
                new StorageInvalidKeyError('absolute')
            );

            expect(result).toBeInstanceOf(StorageKeyInvalidException);
            expect(result).toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.keyInvalid,
                statusCodeKey:
                    EnumStorageStatusCodeError[
                        EnumStorageStatusCodeError.keyInvalid
                    ],
                httpStatus: HttpStatus.BAD_REQUEST,
                messagePath: 'storage.error.keyInvalid',
            });
        });

        it('maps StorageBodyLengthError onto StorageSizeInvalidException', () => {
            const result = util.translate(new StorageBodyLengthError(10, 12));

            expect(result).toBeInstanceOf(StorageSizeInvalidException);
            expect(result).toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.sizeInvalid,
                statusCodeKey:
                    EnumStorageStatusCodeError[
                        EnumStorageStatusCodeError.sizeInvalid
                    ],
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'storage.error.sizeInvalid',
            });
        });

        it.each([
            ['no upstream status', 'NetworkError', undefined],
            ['upstream status 500', 'InternalError', 500],
            ['upstream status 503', 'ServiceUnavailable', 503],
        ])(
            'maps a StorageServiceError with %s onto a sanitized StorageServiceUnavailableException carrying the provider error as rawError',
            (_label, code, upstreamStatus) => {
                const error = new StorageServiceError({
                    operation: 'list',
                    code,
                    message: 'Failure for bucket ack-private',
                    ...(upstreamStatus !== undefined && { upstreamStatus }),
                });

                const result = util.translate(error);

                expect(result).toBeInstanceOf(
                    StorageServiceUnavailableException
                );
                expect(result).toMatchObject({
                    module: 'storage',
                    statusCode: EnumStorageStatusCodeError.serviceUnavailable,
                    statusCodeKey:
                        EnumStorageStatusCodeError[
                            EnumStorageStatusCodeError.serviceUnavailable
                        ],
                    httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
                    messagePath: 'storage.error.serviceUnavailable',
                    message: 'storage.error.serviceUnavailable',
                    rawError: error,
                });
            }
        );

        it('maps StorageKeyConflictError onto AppUnknownException', () => {
            const error = new StorageKeyConflictError('users/user-1');

            const result = util.translate(error);

            expect(result).toBeInstanceOf(AppUnknownException);
            expect(result).toMatchObject({
                httpStatus: HttpStatus.INTERNAL_SERVER_ERROR,
                rawError: error,
            });
        });

        it('maps StorageSignedUrlError onto StorageSignedRequestInvalidException', () => {
            const result = util.translate(new StorageSignedUrlError('expired'));

            expect(result).toBeInstanceOf(StorageSignedRequestInvalidException);
            expect(result).toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.signedRequestInvalid,
                statusCodeKey:
                    EnumStorageStatusCodeError[
                        EnumStorageStatusCodeError.signedRequestInvalid
                    ],
                httpStatus: HttpStatus.FORBIDDEN,
                messagePath: 'storage.error.signedRequestInvalid',
            });
        });

        it.each([
            ['SlowDown', 'SlowDown', 503],
            ['Throttling', 'Throttling', 503],
            ['TooManyRequests', 'TooManyRequests', 500],
            ['upstream status 403', 'AccessDenied', 403],
            ['upstream status 400', 'InvalidRequest', 400],
            ['upstream status 429', 'RateLimited', 429],
        ])(
            'maps a StorageServiceError of %s onto AppUnknownException',
            (_label, code, upstreamStatus) => {
                const error = new StorageServiceError({
                    operation: 'put',
                    code,
                    upstreamStatus,
                });

                const result = util.translate(error);

                expect(result).toBeInstanceOf(AppUnknownException);
                expect(result).toMatchObject({
                    httpStatus: HttpStatus.INTERNAL_SERVER_ERROR,
                    rawError: error,
                });
            }
        );

        it.each([
            [
                'StorageFileNotFoundError',
                new StorageFileNotFoundError('users/user-1/photo.png'),
            ],
            [
                'StorageRangeNotSatisfiableError',
                new StorageRangeNotSatisfiableError('users/user-1/a.png', 0),
            ],
            [
                'StorageMultipartUploadError',
                new StorageMultipartUploadError('NoSuchUpload', 'upload-1'),
            ],
            ['StorageError', new StorageError('disk misconfigured')],
        ])('maps %s onto AppUnknownException', (_label, error) => {
            const result = util.translate(error);

            expect(result).toBeInstanceOf(AppUnknownException);
            expect(result).toMatchObject({ rawError: error });
        });

        it('wraps an unknown error in AppUnknownException', () => {
            const error = new Error('boom');

            const result = util.translate(error);

            expect(result).toBeInstanceOf(AppUnknownException);
            expect(result).toMatchObject({ rawError: error });
        });

        it('returns an AppBaseException unchanged', () => {
            const exception = new StorageSizeInvalidException();

            const result = util.translate(exception);

            expect(result).toBe(exception);
            expect(result).toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.sizeInvalid,
                statusCodeKey:
                    EnumStorageStatusCodeError[
                        EnumStorageStatusCodeError.sizeInvalid
                    ],
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'storage.error.sizeInvalid',
            });
        });
    });
});
