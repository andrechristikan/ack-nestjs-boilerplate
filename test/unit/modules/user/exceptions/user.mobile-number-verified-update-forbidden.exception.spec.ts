import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserMobileNumberVerifiedUpdateForbiddenException } from '@modules/user/exceptions/user.mobile-number-verified-update-forbidden.exception';

describe('UserMobileNumberVerifiedUpdateForbiddenException', () => {
    describe('constructor', () => {
        it('declares the user module contract for a mobile number that is verified', () => {
            const exception =
                new UserMobileNumberVerifiedUpdateForbiddenException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'user',
                statusCode: 51036,
                statusCodeKey: 'mobileNumberVerifiedUpdateForbidden',
                httpStatus: HttpStatus.FORBIDDEN,
                messagePath: 'user.error.mobileNumberVerifiedUpdateForbidden',
            });
            expect(exception.statusCode).toBe(
                EnumUserStatusCodeError.mobileNumberVerifiedUpdateForbidden
            );
        });
    });
});
