import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';

describe('StorageKeyInvalidException', () => {
    describe('constructor', () => {
        it('declares the storage module contract for a refused object key', () => {
            const exception = new StorageKeyInvalidException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'storage',
                statusCode: 51801,
                statusCodeKey: 'keyInvalid',
                httpStatus: HttpStatus.BAD_REQUEST,
                messagePath: 'storage.error.keyInvalid',
            });
            expect(exception.statusCode).toBe(
                EnumStorageStatusCodeError.keyInvalid
            );
        });
    });
});
