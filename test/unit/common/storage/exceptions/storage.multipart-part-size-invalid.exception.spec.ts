import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageMultipartPartSizeInvalidException } from '@common/storage/exceptions/storage.multipart-part-size-invalid.exception';

describe('StorageMultipartPartSizeInvalidException', () => {
    describe('constructor', () => {
        it('declares the storage module contract for a refused multipart part size', () => {
            const exception = new StorageMultipartPartSizeInvalidException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'storage',
                statusCode: 51803,
                statusCodeKey: 'multipartPartSizeInvalid',
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'storage.error.multipartPartSizeInvalid',
            });
            expect(exception.statusCode).toBe(
                EnumStorageStatusCodeError.multipartPartSizeInvalid
            );
        });
    });
});
