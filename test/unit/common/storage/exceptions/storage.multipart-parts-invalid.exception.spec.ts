import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageMultipartPartsInvalidException } from '@common/storage/exceptions/storage.multipart-parts-invalid.exception';

describe('StorageMultipartPartsInvalidException', () => {
    describe('constructor', () => {
        it('declares the storage module contract for parts that do not match the declared upload', () => {
            const exception = new StorageMultipartPartsInvalidException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'storage',
                statusCode: 51806,
                statusCodeKey: 'multipartPartsInvalid',
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'storage.error.multipartPartsInvalid',
            });
            expect(exception.statusCode).toBe(
                EnumStorageStatusCodeError.multipartPartsInvalid
            );
        });
    });
});
