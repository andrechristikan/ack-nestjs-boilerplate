import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserImportSizeExceededException } from '@modules/user/exceptions/user.import-size-exceeded.exception';

describe('UserImportSizeExceededException', () => {
    describe('constructor', () => {
        it('declares the user module contract for an import file above the maximum size', () => {
            const exception = new UserImportSizeExceededException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.importSizeExceeded,
                statusCodeKey:
                    EnumUserStatusCodeError[
                        EnumUserStatusCodeError.importSizeExceeded
                    ],
                httpStatus: HttpStatus.BAD_REQUEST,
                messagePath: 'user.error.importSizeExceeded',
            });
        });
    });
});
