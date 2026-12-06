import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserMobileNumberNotVerifiedException } from '@modules/user/exceptions/user.mobile-number-not-verified.exception';

describe('UserMobileNumberNotVerifiedException', () => {
    describe('constructor', () => {
        it('declares the user module contract for a mobile number that is not verified', () => {
            const exception = new UserMobileNumberNotVerifiedException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberNotVerified,
                statusCodeKey:
                    EnumUserStatusCodeError[
                        EnumUserStatusCodeError.mobileNumberNotVerified
                    ],
                httpStatus: HttpStatus.BAD_REQUEST,
                messagePath: 'user.error.mobileNumberNotVerified',
            });
        });
    });
});
