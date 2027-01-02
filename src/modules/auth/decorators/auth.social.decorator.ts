import {
    UseGuards,
    applyDecorators,
    createParamDecorator,
} from '@nestjs/common';
import { ClsServiceManager } from 'nestjs-cls';
import { RequestContextMissingException } from '@common/request/exceptions/request.context-missing.exception';
import type { IAuthSocialContext } from '@modules/auth/interfaces/auth.interface';
import {
    AuthSocialContextStoreKey,
    AuthSocialGithubProtectedDocErrors,
    AuthSocialGoogleProtectedDocErrors,
} from '@modules/auth/constants/auth.constant';
import { DocErrors } from '@common/doc/decorators/doc.decorator';
import { AuthSocialGithubGuard } from '@modules/auth/guards/social/auth.social.github.guard';
import { AuthSocialGoogleGuard } from '@modules/auth/guards/social/auth.social.google.guard';

/** @public */
export const AuthSocialContext = createParamDecorator(
    (): IAuthSocialContext => {
        const authContext =
            ClsServiceManager.getClsService().get<IAuthSocialContext | null>(
                AuthSocialContextStoreKey
            ) ?? null;
        if (authContext === null) {
            throw new RequestContextMissingException(AuthSocialContextStoreKey);
        }

        return authContext;
    }
);

/** @public */
export function AuthSocialGithubProtected(): MethodDecorator {
    return applyDecorators(
        UseGuards(AuthSocialGithubGuard),
        DocErrors(...AuthSocialGithubProtectedDocErrors)
    );
}

/** @public */
export function AuthSocialGoogleProtected(): MethodDecorator {
    return applyDecorators(
        UseGuards(AuthSocialGoogleGuard),
        DocErrors(...AuthSocialGoogleProtectedDocErrors)
    );
}
