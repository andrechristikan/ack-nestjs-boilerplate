import {
    EnumActivityLogAction,
    EnumUserSignUpWith,
} from '@generated/prisma-client/client';
import { AuthSocialGithubInvalidException } from '@modules/auth/exceptions/auth.social-github-invalid.exception';
import { AuthSocialGoogleInvalidException } from '@modules/auth/exceptions/auth.social-google-invalid.exception';
import { EnumFeatureFlagKey } from '@modules/feature-flag/enums/feature-flag.enum';
import type { IUserSocialLoginContracts } from '@modules/user/interfaces/user.interface';

/** @public */
export const UserSocialLoginContract: IUserSocialLoginContracts = {
    socialGoogle: {
        signUpWith: EnumUserSignUpWith.socialGoogle,
        featureFlagKey: EnumFeatureFlagKey.loginWithGoogle,
        loginAction: EnumActivityLogAction.userLoggedInWithGoogle,
        invalidException: AuthSocialGoogleInvalidException,
    },
    socialGithub: {
        signUpWith: EnumUserSignUpWith.socialGithub,
        featureFlagKey: EnumFeatureFlagKey.loginWithGithub,
        loginAction: EnumActivityLogAction.userLoggedInWithGithub,
        invalidException: AuthSocialGithubInvalidException,
    },
};
