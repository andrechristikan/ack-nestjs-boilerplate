import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';

describe('StorageSizeInvalidException', () => {
    describe('constructor', () => {
        it('declares the storage module contract for a refused object size', () => {
            const exception = new StorageSizeInvalidException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'storage',
                statusCode: 51802,
                statusCodeKey: 'sizeInvalid',
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'storage.error.sizeInvalid',
            });
            expect(exception.statusCode).toBe(
                EnumStorageStatusCodeError.sizeInvalid
            );
        });
    });
});
