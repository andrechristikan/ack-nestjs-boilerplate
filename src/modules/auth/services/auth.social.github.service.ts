import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    HttpClient,
    HttpNetworkError,
    HttpTimeoutError,
} from '@nestjs/http-client';
import type { HttpResponse } from '@nestjs/http-client';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import {
    AuthSocialGithubApiMediaType,
    AuthSocialGithubApiVersion,
    AuthSocialGithubClientErrorCodes,
    AuthSocialGithubEmailUnverifiedErrorCode,
    AuthSocialGithubGrantUrlPattern,
    AuthSocialGithubRateLimitExhaustedRemaining,
} from '@modules/auth/constants/auth.constant';
import {
    EnumAuthHeader,
    EnumAuthScheme,
    EnumAuthSocialUrl,
} from '@modules/auth/enums/auth.enum';
import { AuthProviderUnavailableException } from '@modules/auth/exceptions/auth.provider-unavailable.exception';
import { AuthSocialGithubEmailUnverifiedException } from '@modules/auth/exceptions/auth.social-github-email-unverified.exception';
import { AuthSocialGithubInvalidException } from '@modules/auth/exceptions/auth.social-github-invalid.exception';
import { AuthSocialGithubNotConfiguredException } from '@modules/auth/exceptions/auth.social-github-not-configured.exception';
import type { AuthSocialGithubRequestDto } from '@modules/auth/dtos/request/auth.social-github.request.dto';
import type {
    IAuthSocialGithubEmail,
    IAuthSocialGithubToken,
    IAuthSocialGithubUser,
    IAuthSocialVerified,
} from '@modules/auth/interfaces/auth.interface';
import {
    EnumRequestContentType,
    EnumRequestHeader,
} from '@common/request/enums/request.enum';
import { EnumResponseHeader } from '@common/response/enums/response.enum';

@Injectable()
export class AuthSocialGithubService {
    private readonly clientId: string | null;
    private readonly clientSecret: string | null;

    constructor(
        private readonly configService: ConfigService,
        private readonly httpClient: HttpClient,
        private readonly helperStringService: HelperStringService
    ) {
        this.clientId = this.configService.get<string | null>(
            'auth.social.github.clientId'
        )!;
        this.clientSecret = this.configService.get<string | null>(
            'auth.social.github.clientSecret'
        )!;
    }

    private isUnreachable(error: unknown): boolean {
        return (
            error instanceof HttpNetworkError ||
            error instanceof HttpTimeoutError
        );
    }

    private isRateLimited(response: HttpResponse<unknown>): boolean {
        const isLimitStatus =
            response.status === HttpStatus.FORBIDDEN ||
            response.status === HttpStatus.TOO_MANY_REQUESTS;
        const hasRetryAfter = response.headers.has(
            EnumResponseHeader.retryAfter
        );
        const isExhausted =
            response.headers.get(EnumResponseHeader.rateLimitRemaining) ===
            AuthSocialGithubRateLimitExhaustedRemaining;

        return isLimitStatus && (hasRetryAfter || isExhausted);
    }

    private assertAvailable(response: HttpResponse<unknown>): void {
        const isServerError =
            response.status >= HttpStatus.INTERNAL_SERVER_ERROR;
        const isRateLimited = this.isRateLimited(response);
        if (isServerError || isRateLimited) {
            throw new AuthProviderUnavailableException(response.data);
        }
    }

    private async postToken(
        clientId: string,
        clientSecret: string,
        dto: AuthSocialGithubRequestDto
    ): Promise<HttpResponse<IAuthSocialGithubToken>> {
        try {
            return await this.httpClient.post<IAuthSocialGithubToken>(
                EnumAuthSocialUrl.githubToken,
                {
                    body: new URLSearchParams({
                        client_id: clientId,
                        client_secret: clientSecret,
                        code: dto.code,
                        redirect_uri: dto.redirectUri,
                        code_verifier: dto.codeVerifier,
                    }),
                    headers: {
                        [EnumRequestHeader.accept]: EnumRequestContentType.json,
                    },
                    throwOnHttpError: false,
                }
            );
        } catch (err: unknown) {
            const isUnreachable = this.isUnreachable(err);
            if (isUnreachable) {
                throw new AuthProviderUnavailableException(err);
            }

            throw new AppUnknownException(err);
        }
    }

    private async get<T>(url: string, token: string): Promise<HttpResponse<T>> {
        try {
            return await this.httpClient.get<T>(url, {
                headers: {
                    [EnumRequestHeader.authorization]: `${EnumAuthScheme.bearer} ${token}`,
                    [EnumRequestHeader.accept]: AuthSocialGithubApiMediaType,
                    [EnumAuthHeader.githubApiVersion]:
                        AuthSocialGithubApiVersion,
                },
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

    private readAccessToken(
        response: HttpResponse<IAuthSocialGithubToken>
    ): string {
        this.assertAvailable(response);

        const { data } = response;
        if (typeof data !== 'object' || data === null) {
            throw new AppUnknownException(data);
        }

        if (typeof data.error === 'string') {
            if (data.error === AuthSocialGithubEmailUnverifiedErrorCode) {
                throw new AuthSocialGithubEmailUnverifiedException(data);
            }

            throw AuthSocialGithubClientErrorCodes.has(data.error)
                ? new AuthSocialGithubInvalidException(data)
                : new AppUnknownException(data);
        }

        if (typeof data.access_token !== 'string') {
            throw new AppUnknownException(data);
        }

        return data.access_token;
    }

    private assertReadable(response: HttpResponse<unknown>): void {
        this.assertAvailable(response);

        if (response.ok) {
            return;
        }

        const isRefused =
            response.status === HttpStatus.UNAUTHORIZED ||
            response.status === HttpStatus.FORBIDDEN ||
            response.status === HttpStatus.NOT_FOUND;
        if (isRefused) {
            throw new AuthSocialGithubInvalidException(response.data);
        }

        throw new AppUnknownException(response.data);
    }

    private async readSubject(token: string): Promise<string> {
        const response = await this.get<IAuthSocialGithubUser>(
            EnumAuthSocialUrl.githubUser,
            token
        );
        this.assertReadable(response);

        const { data } = response;
        if (
            typeof data !== 'object' ||
            data === null ||
            typeof data.id !== 'number'
        ) {
            throw new AppUnknownException(data);
        }

        return String(data.id);
    }

    private async readEmail(token: string): Promise<string> {
        const response = await this.get<IAuthSocialGithubEmail[]>(
            EnumAuthSocialUrl.githubUserEmails,
            token
        );
        this.assertReadable(response);

        const { data } = response;
        if (!Array.isArray(data)) {
            throw new AppUnknownException(data);
        }

        const primary = data.find(entry => entry.primary && entry.verified);
        if (!primary) {
            throw new AuthSocialGithubEmailUnverifiedException(
                'GitHub account has no primary verified email'
            );
        }

        return primary.email;
    }

    private assertConfigured(): { clientId: string; clientSecret: string } {
        if (this.clientId === null || this.clientSecret === null) {
            throw new AuthSocialGithubNotConfiguredException();
        }

        return { clientId: this.clientId, clientSecret: this.clientSecret };
    }

    private async deleteAuthorization(
        tokenClientId: string,
        token: string,
        credentials: { clientId: string; clientSecret: string }
    ): Promise<HttpResponse<unknown>> {
        const basic = Buffer.from(
            `${credentials.clientId}:${credentials.clientSecret}`
        ).toString('base64');
        const grantUrl = this.helperStringService.fillPattern(
            AuthSocialGithubGrantUrlPattern,
            { clientId: tokenClientId }
        );

        try {
            return await this.httpClient.delete(grantUrl, {
                headers: {
                    [EnumRequestHeader.authorization]: `${EnumAuthScheme.basic} ${basic}`,
                    [EnumRequestHeader.accept]: AuthSocialGithubApiMediaType,
                    [EnumAuthHeader.githubApiVersion]:
                        AuthSocialGithubApiVersion,
                },
                json: { access_token: token },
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

    async verify(
        dto: AuthSocialGithubRequestDto
    ): Promise<IAuthSocialVerified> {
        const { clientId, clientSecret } = this.assertConfigured();

        const tokenResponse = await this.postToken(clientId, clientSecret, dto);
        const accessToken = this.readAccessToken(tokenResponse);

        const [subject, email] = await Promise.all([
            this.readSubject(accessToken),
            this.readEmail(accessToken),
        ]);

        return {
            subject,
            email,
            emailVerified: true,
            token: accessToken,
            tokenClientId: clientId,
        };
    }

    /** Resolves when the grant is gone or was already gone (204, 404, 422). */
    async revoke(tokenClientId: string, token: string): Promise<void> {
        const credentials = this.assertConfigured();

        const response = await this.deleteAuthorization(
            tokenClientId,
            token,
            credentials
        );
        this.assertAvailable(response);

        const isDone =
            response.status === HttpStatus.NO_CONTENT ||
            response.status === HttpStatus.NOT_FOUND ||
            response.status === HttpStatus.UNPROCESSABLE_ENTITY;
        if (!isDone) {
            throw new AppUnknownException(response.data);
        }
    }
}
