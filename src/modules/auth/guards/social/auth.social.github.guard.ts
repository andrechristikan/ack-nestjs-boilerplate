import type { IRequestApp } from '@common/request/interfaces/request.interface';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { AuthSocialContextStoreKey } from '@modules/auth/constants/auth.constant';
import { AuthSocialGithubRequestSchema } from '@modules/auth/dtos/request/auth.social-github.request.dto';
import { AuthSocialGithubRequiredException } from '@modules/auth/exceptions/auth.social-github-required.exception';
import type { IAuthSocialContext } from '@modules/auth/interfaces/auth.interface';
import { AuthService } from '@modules/auth/services/auth.service';
import { Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

@Injectable()
export class AuthSocialGithubGuard implements CanActivate {
    constructor(
        private readonly authService: AuthService,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<IRequestApp>();

        const body: Record<string, unknown> = request.body ?? {};
        const parsed = AuthSocialGithubRequestSchema.safeParse({
            code: body.code,
            redirectUri: body.redirectUri,
            codeVerifier: body.codeVerifier,
        });
        if (!parsed.success) {
            throw new AuthSocialGithubRequiredException();
        }

        const { email, emailVerified, subject } =
            await this.authService.validateOauthGithub(
                parsed.data.code,
                parsed.data.redirectUri,
                parsed.data.codeVerifier
            );
        this.requestStoreService.set<IAuthSocialContext>(
            AuthSocialContextStoreKey,
            { email, emailVerified, subject }
        );

        return true;
    }
}
