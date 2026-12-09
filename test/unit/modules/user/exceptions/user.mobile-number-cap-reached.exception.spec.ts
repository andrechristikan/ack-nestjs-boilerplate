import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserMobileNumberCapReachedException } from '@modules/user/exceptions/user.mobile-number-cap-reached.exception';

describe('UserMobileNumberCapReachedException', () => {
    describe('constructor', () => {
        it('declares the user module contract for a mobile number at the per-user cap', () => {
            const exception = new UserMobileNumberCapReachedException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.mobileNumberCapReached,
                statusCodeKey:
                    EnumUserStatusCodeError[
                        EnumUserStatusCodeError.mobileNumberCapReached
                    ],
                httpStatus: HttpStatus.BAD_REQUEST,
                messagePath: 'user.error.mobileNumberCapReached',
            });
        });
    });
});
