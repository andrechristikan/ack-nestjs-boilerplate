import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageUnavailableException } from '@common/storage/exceptions/storage.unavailable.exception';

describe('StorageUnavailableException', () => {
    describe('constructor', () => {
        it('declares the storage module contract for an unreachable bucket', () => {
            const exception = new StorageUnavailableException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'storage',
                statusCode: 51800,
                statusCodeKey: 'unavailable',
                httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
                messagePath: 'storage.error.unavailable',
                rawError: null,
            });
            expect(exception.statusCode).toBe(
                EnumStorageStatusCodeError.unavailable
            );
        });

        it('carries the caught error as rawError and cause', () => {
            const error = new Error('connect ECONNREFUSED');

            const exception = new StorageUnavailableException(error);

            expect(exception).toMatchObject({
                rawError: error,
                cause: error,
            });
        });
    });
});
