import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import {
    AuthGoogleCertificateErrorPrefix,
    AuthJwksErrorName,
    AuthProviderNetworkErrorCodes,
} from '@modules/auth/constants/auth.constant';
import { AuthJwtAccessTokenInvalidException } from '@modules/auth/exceptions/auth.jwt-access-token-invalid.exception';
import { AuthJwtRefreshTokenInvalidException } from '@modules/auth/exceptions/auth.jwt-refresh-token-invalid.exception';
import type { AuthSocialGithubRequestDto } from '@modules/auth/dtos/request/auth.social-github.request.dto';
import type { AuthSocialGoogleRequestDto } from '@modules/auth/dtos/request/auth.social-google.request.dto';
import { AuthProviderUnavailableException } from '@modules/auth/exceptions/auth.provider-unavailable.exception';
import type {
    IAuthJwtAccessTokenPayload,
    IAuthJwtPayloadIdentified,
    IAuthJwtRefreshTokenPayload,
    IAuthSocialContext,
} from '@modules/auth/interfaces/auth.interface';
import { AuthSocialGithubService } from '@modules/auth/services/auth.social.github.service';
import { AuthSocialGoogleService } from '@modules/auth/services/auth.social.google.service';
import { AuthSocialService } from '@modules/auth/services/auth.social.service';
import { SessionRevokedException } from '@modules/session/exceptions/session.revoked.exception';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AuthService {
    constructor(
        private readonly authSocialService: AuthSocialService,
        private readonly authSocialGithubService: AuthSocialGithubService,
        private readonly authSocialGoogleService: AuthSocialGoogleService
    ) {}

    private isTokenPayloadValid<
        T extends { sub?: string; jti?: string; sessionId: string },
    >(payload: T): payload is IAuthJwtPayloadIdentified<T> {
        const { sub, sessionId, jti } = payload;

        return (
            !!sub &&
            !!sessionId &&
            typeof sub === 'string' &&
            !!jti &&
            typeof jti === 'string'
        );
    }

    private toProviderUnavailableException(
        error: unknown
    ): AuthProviderUnavailableException | null {
        if (!(error instanceof Error)) {
            return null;
        }

        const isFlagged =
            'isEndpointUnavailable' in error &&
            error.isEndpointUnavailable === true;
        const isJwksError = error.name === AuthJwksErrorName;
        const isGoogleCertificateError = error.message.startsWith(
            AuthGoogleCertificateErrorPrefix
        );
        const isNetworkError =
            'code' in error &&
            typeof error.code === 'string' &&
            AuthProviderNetworkErrorCodes.has(error.code);
        if (
            isFlagged ||
            isJwksError ||
            isGoogleCertificateError ||
            isNetworkError
        ) {
            return new AuthProviderUnavailableException(error);
        }

        return null;
    }

    private assertJwtGuardError(err: Error | null, info: Error | null): void {
        if (err instanceof AppBaseException) {
            throw err;
        }

        if (err) {
            throw new AppUnknownException(
                err,
                'Validating the JWT session failed'
            );
        }

        const unavailable = this.toProviderUnavailableException(info);
        if (unavailable instanceof AppBaseException) {
            throw unavailable;
        }
    }

    validateJwtAccessStrategy(
        payload: IAuthJwtAccessTokenPayload
    ): IAuthJwtPayloadIdentified<IAuthJwtAccessTokenPayload> {
        const isValid = this.isTokenPayloadValid(payload);
        if (!isValid) {
            throw new AuthJwtAccessTokenInvalidException();
        }

        return payload;
    }

    validateJwtAccessSession(
        payload: IAuthJwtPayloadIdentified<IAuthJwtAccessTokenPayload>,
        isActive: boolean
    ): IAuthJwtAccessTokenPayload {
        if (!isActive) {
            throw new SessionRevokedException();
        }

        return payload;
    }

    validateJwtAccessGuard(
        err: Error | null,
        user: IAuthJwtAccessTokenPayload | null,
        info: Error | null
    ): IAuthJwtAccessTokenPayload {
        if (err || !user) {
            this.assertJwtGuardError(err, info);

            throw new AuthJwtAccessTokenInvalidException(info);
        }

        return user;
    }

    async validateJwtRefreshStrategy(
        payload: IAuthJwtRefreshTokenPayload
    ): Promise<IAuthJwtRefreshTokenPayload> {
        const isValid = this.isTokenPayloadValid(payload);
        if (!isValid) {
            throw new AuthJwtRefreshTokenInvalidException();
        }

        return payload;
    }

    validateJwtRefreshGuard(
        err: Error | null,
        user: IAuthJwtRefreshTokenPayload | null,
        info: Error | null
    ): IAuthJwtRefreshTokenPayload {
        if (err || !user) {
            this.assertJwtGuardError(err, info);

            throw new AuthJwtRefreshTokenInvalidException(info);
        }

        return user;
    }

    async validateOauthGithub(
        dto: AuthSocialGithubRequestDto
    ): Promise<IAuthSocialContext> {
        const verified = await this.authSocialGithubService.verify(dto);

        await this.authSocialService.consumeNonce(dto.nonce);

        return {
            email: verified.email,
            emailVerified: verified.emailVerified,
            subject: verified.subject,
            token: verified.token,
            tokenClientId: verified.tokenClientId,
        };
    }

    async validateOauthGoogle(
        dto: AuthSocialGoogleRequestDto
    ): Promise<IAuthSocialContext> {
        const verified = await this.authSocialGoogleService.verify(dto);

        await this.authSocialService.consumeNonce(dto.nonce);

        return {
            email: verified.email,
            emailVerified: verified.emailVerified,
            subject: verified.subject,
            token: verified.token,
            tokenClientId: verified.tokenClientId,
        };
    }
}
