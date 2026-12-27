import { HttpStatus } from '@nestjs/common';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { StorageInitializationFailedException } from '@common/storage/exceptions/storage.initialization-failed.exception';

describe('StorageInitializationFailedException', () => {
    describe('constructor', () => {
        it('declares the `app` unknown contract with its description as message and the caught error as rawError and cause', () => {
            const error = new Error('boom');

            const exception = new StorageInitializationFailedException(error);

            expect(exception).toBeInstanceOf(AppUnknownException);
            expect(exception).toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                statusCodeKey:
                    EnumAppStatusCodeError[EnumAppStatusCodeError.unknown],
                httpStatus: HttpStatus.INTERNAL_SERVER_ERROR,
                messagePath: 'http.serverError.internalServerError',
                message: 'Failed to initialize storage disks',
                rawError: error,
                cause: error,
            });
        });
    });
});
