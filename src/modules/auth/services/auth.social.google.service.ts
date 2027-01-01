import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    HttpClient,
    HttpNetworkError,
    HttpTimeoutError,
} from '@nestjs/http-client';
import type { HttpResponse } from '@nestjs/http-client';
import { OAuth2Client } from 'google-auth-library';
import type { TokenPayload } from 'google-auth-library';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { HelperHashService } from '@common/helper/services/helper.hash.service';
import {
    AuthGoogleCertificateErrorPrefix,
    AuthProviderNetworkErrorCodes,
    AuthSocialAuthorizationCodeGrantType,
    AuthSocialGoogleClientErrorCodes,
} from '@modules/auth/constants/auth.constant';
import { EnumAuthSocialUrl } from '@modules/auth/enums/auth.enum';
import type { AuthSocialGoogleRequestDto } from '@modules/auth/dtos/request/auth.social-google.request.dto';
import { AuthProviderUnavailableException } from '@modules/auth/exceptions/auth.provider-unavailable.exception';
import { AuthSocialGoogleInvalidException } from '@modules/auth/exceptions/auth.social-google-invalid.exception';
import { AuthSocialGoogleNotConfiguredException } from '@modules/auth/exceptions/auth.social-google-not-configured.exception';
import { AuthSocialNonceInvalidException } from '@modules/auth/exceptions/auth.social-nonce-invalid.exception';
import type {
    IAuthSocialProviderToken,
    IAuthSocialVerified,
} from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class AuthSocialGoogleService {
    private readonly google: {
        client: OAuth2Client;
        clientId: string;
        clientSecret: string;
    } | null;

    constructor(
        private readonly configService: ConfigService,
        private readonly httpClient: HttpClient,
        private readonly helperHashService: HelperHashService
    ) {
        const clientId = this.configService.get<string | null>(
            'auth.social.google.clientId'
        )!;
        const clientSecret = this.configService.get<string | null>(
            'auth.social.google.clientSecret'
        )!;
        const timeoutInMs = this.configService.get<number>(
            'auth.social.timeoutInMs'
        )!;

        this.google =
            clientId !== null && clientSecret !== null
                ? {
                      client: new OAuth2Client({
                          clientId,
                          transporterOptions: {
                              timeout: timeoutInMs,
                              redirect: 'error',
                              retryConfig: { retry: 0 },
                          },
                      }),
                      clientId,
                      clientSecret,
                  }
                : null;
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
        const isCertificateError = error.message.startsWith(
            AuthGoogleCertificateErrorPrefix
        );
        const isNetworkError =
            'code' in error &&
            typeof error.code === 'string' &&
            AuthProviderNetworkErrorCodes.has(error.code);
        if (isFlagged || isCertificateError || isNetworkError) {
            return new AuthProviderUnavailableException(error);
        }

        return null;
    }

    private isUnreachable(error: unknown): boolean {
        return (
            error instanceof HttpNetworkError ||
            error instanceof HttpTimeoutError
        );
    }

    private assertAvailable(response: HttpResponse<unknown>): void {
        const isServerError =
            response.status >= HttpStatus.INTERNAL_SERVER_ERROR;
        const isRateLimited = response.status === HttpStatus.TOO_MANY_REQUESTS;
        if (isServerError || isRateLimited) {
            throw new AuthProviderUnavailableException(response.data);
        }
    }

    private assertConfigured(): {
        client: OAuth2Client;
        clientId: string;
        clientSecret: string;
    } {
        if (this.google === null) {
            throw new AuthSocialGoogleNotConfiguredException();
        }

        return this.google;
    }

    private async post<T>(
        url: string,
        body: URLSearchParams
    ): Promise<HttpResponse<T>> {
        try {
            return await this.httpClient.post<T>(url, {
                body,
                throwOnHttpError: false,
            });
        } catch (err: unknown) {
            const isUnreachable = this.isUnreachable(err);
            if (isUnreachable) {
                throw new AuthProviderUnavailableException(err);
            }

            throw new AppUnknownException(err);
        }
    }

    private readTokens(response: HttpResponse<IAuthSocialProviderToken>): {
        idToken: string;
        refreshToken: string | null;
    } {
        this.assertAvailable(response);

        const { data } = response;
        if (typeof data !== 'object' || data === null) {
            throw new AppUnknownException(data);
        }

        if (typeof data.error === 'string') {
            throw AuthSocialGoogleClientErrorCodes.has(data.error)
                ? new AuthSocialGoogleInvalidException(data)
                : new AppUnknownException(data);
        }

        if (typeof data.id_token !== 'string') {
            throw new AppUnknownException(
                'Google token response carries no id_token'
            );
        }

        return {
            idToken: data.id_token,
            refreshToken: data.refresh_token ?? null,
        };
    }

    private async verifyIdToken(
        idToken: string,
        google: { client: OAuth2Client; clientId: string }
    ): Promise<TokenPayload | undefined> {
        try {
            const login = await google.client.verifyIdToken({
                idToken,
                audience: google.clientId,
            });

            return login.getPayload();
        } catch (err: unknown) {
            const unavailable = this.toProviderUnavailableException(err);

            throw unavailable ?? new AuthSocialGoogleInvalidException(err);
        }
    }

    async verify(
        dto: AuthSocialGoogleRequestDto
    ): Promise<IAuthSocialVerified> {
        const google = this.assertConfigured();

        const tokenResponse = await this.post<IAuthSocialProviderToken>(
            EnumAuthSocialUrl.googleToken,
            new URLSearchParams({
                client_id: google.clientId,
                client_secret: google.clientSecret,
                code: dto.code,
                code_verifier: dto.codeVerifier,
                grant_type: AuthSocialAuthorizationCodeGrantType,
                redirect_uri: dto.redirectUri,
            })
        );
        const { idToken, refreshToken } = this.readTokens(tokenResponse);

        const payload = await this.verifyIdToken(idToken, google);
        if (!payload) {
            throw new AuthSocialGoogleInvalidException(
                'Unable to extract payload from Google token'
            );
        }
        if (!payload.email) {
            throw new AuthSocialGoogleInvalidException(
                'Google token payload does not contain email'
            );
        }
        if (!payload.email_verified) {
            throw new AuthSocialGoogleInvalidException(
                'Google token payload does not contain email_verified'
            );
        }
        if (!payload.sub) {
            throw new AuthSocialGoogleInvalidException(
                'Google token payload does not contain sub'
            );
        }

        if (payload.nonce === undefined) {
            throw new AuthSocialNonceInvalidException();
        }

        const isNonceMatch = this.helperHashService.sha256Compare(
            dto.nonce,
            payload.nonce
        );
        if (!isNonceMatch) {
            throw new AuthSocialNonceInvalidException();
        }

        return {
            subject: payload.sub,
            email: payload.email,
            emailVerified: true,
            token: refreshToken,
            tokenClientId: google.clientId,
        };
    }

    /** Resolves when Google revoked the token or no longer holds it (200, 400). */
    async revoke(_tokenClientId: string, token: string): Promise<void> {
        const response = await this.post<unknown>(
            EnumAuthSocialUrl.googleRevoke,
            new URLSearchParams({ token })
        );
        this.assertAvailable(response);

        const isDone =
            response.status === HttpStatus.OK ||
            response.status === HttpStatus.BAD_REQUEST;
        if (!isDone) {
            throw new AppUnknownException(response.data);
        }
    }
}
