import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserImportContentInvalidException } from '@modules/user/exceptions/user.import-content-invalid.exception';

describe('UserImportContentInvalidException', () => {
    describe('constructor', () => {
        it('declares the user module contract for an import file that is empty or not csv text', () => {
            const exception = new UserImportContentInvalidException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.importContentInvalid,
                statusCodeKey:
                    EnumUserStatusCodeError[
                        EnumUserStatusCodeError.importContentInvalid
                    ],
                httpStatus: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                messagePath: 'user.error.importContentInvalid',
            });
        });
    });
});
