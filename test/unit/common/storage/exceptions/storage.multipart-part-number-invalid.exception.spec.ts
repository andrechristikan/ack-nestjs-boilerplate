import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageMultipartPartNumberInvalidException } from '@common/storage/exceptions/storage.multipart-part-number-invalid.exception';

describe('StorageMultipartPartNumberInvalidException', () => {
    describe('constructor', () => {
        it('declares the storage module contract for a part number outside the upload', () => {
            const exception = new StorageMultipartPartNumberInvalidException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'storage',
                statusCode: 51805,
                statusCodeKey: 'multipartPartNumberInvalid',
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'storage.error.multipartPartNumberInvalid',
            });
            expect(exception.statusCode).toBe(
                EnumStorageStatusCodeError.multipartPartNumberInvalid
            );
        });
    });
});
