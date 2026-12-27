import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserImportKeyInvalidException } from '@modules/user/exceptions/user.import-key-invalid.exception';

describe('UserImportKeyInvalidException', () => {
    describe('constructor', () => {
        it('declares the user module contract for an import key outside the admin scope or naming no file', () => {
            const exception = new UserImportKeyInvalidException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.importKeyInvalid,
                statusCodeKey:
                    EnumUserStatusCodeError[
                        EnumUserStatusCodeError.importKeyInvalid
                    ],
                httpStatus: HttpStatus.BAD_REQUEST,
                messagePath: 'user.error.importKeyInvalid',
            });
        });
    });
});
