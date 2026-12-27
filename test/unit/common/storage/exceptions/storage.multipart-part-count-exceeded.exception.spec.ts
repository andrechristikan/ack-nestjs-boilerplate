import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageMultipartPartCountExceededException } from '@common/storage/exceptions/storage.multipart-part-count-exceeded.exception';

describe('StorageMultipartPartCountExceededException', () => {
    describe('constructor', () => {
        it('declares the storage module contract for a multipart upload with too many parts', () => {
            const exception = new StorageMultipartPartCountExceededException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'storage',
                statusCode: 51804,
                statusCodeKey: 'multipartPartCountExceeded',
                httpStatus: HttpStatus.UNPROCESSABLE_ENTITY,
                messagePath: 'storage.error.multipartPartCountExceeded',
            });
            expect(exception.statusCode).toBe(
                EnumStorageStatusCodeError.multipartPartCountExceeded
            );
        });
    });
});
