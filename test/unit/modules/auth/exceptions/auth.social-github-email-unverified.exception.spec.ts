import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import { AuthSocialGithubEmailUnverifiedException } from '@modules/auth/exceptions/auth.social-github-email-unverified.exception';

describe('AuthSocialGithubEmailUnverifiedException', () => {
    describe('constructor', () => {
        it('declares the auth module contract for an unverified GitHub primary email', () => {
            const rawError = new Error('github email unverified');

            const exception = new AuthSocialGithubEmailUnverifiedException(
                rawError
            );

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubEmailUnverified,
                statusCodeKey:
                    EnumAuthStatusCodeError[
                        EnumAuthStatusCodeError.socialGithubEmailUnverified
                    ],
                httpStatus: HttpStatus.UNAUTHORIZED,
                messagePath: 'auth.error.socialGithubEmailUnverified',
                rawError,
            });
        });
    });
});
