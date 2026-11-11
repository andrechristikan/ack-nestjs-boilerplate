import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperHashService } from '@common/helper/services/helper.hash.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpClient } from '@nestjs/http-client';
import type { HttpRequestOptions } from '@nestjs/http-client';
import { LoginTicket, OAuth2Client } from 'google-auth-library';
import type { TokenPayload } from 'google-auth-library';
import verifyAppleToken from 'verify-apple-id-token';
import type { VerifyAppleIdTokenResponse } from 'verify-apple-id-token';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import {
    AuthBearerScheme,
    AuthSocialGithubClientErrorCodes,
    AuthSocialGithubEmailsPath,
    AuthSocialGithubRateLimitRemainingHeaderName,
    AuthSocialGithubRetryAfterHeaderName,
    AuthSocialGithubUserPath,
} from '@modules/auth/constants/auth.constant';
import { AuthProviderUnavailableException } from '@modules/auth/exceptions/auth.provider-unavailable.exception';
import { AuthSocialGithubInvalidException } from '@modules/auth/exceptions/auth.social-github-invalid.exception';
import { AuthSocialGithubNotConfiguredException } from '@modules/auth/exceptions/auth.social-github-not-configured.exception';
import { AuthSocialAppleInvalidException } from '@modules/auth/exceptions/auth.social-apple-invalid.exception';
import { AuthSocialAppleNotConfiguredException } from '@modules/auth/exceptions/auth.social-apple-not-configured.exception';
import { AuthSocialGoogleInvalidException } from '@modules/auth/exceptions/auth.social-google-invalid.exception';
import { AuthSocialNonceInvalidException } from '@modules/auth/exceptions/auth.social-nonce-invalid.exception';
import { AuthSocialGoogleNotConfiguredException } from '@modules/auth/exceptions/auth.social-google-not-configured.exception';
import type {
    IAuthSocialGithubAccount,
    IAuthSocialGithubEmail,
    IAuthSocialGithubResponse,
    IAuthSocialGithubToken,
    IAuthSocialGithubUser,
    IAuthSocialNonce,
} from '@modules/auth/interfaces/auth.interface';
import { AuthSocialNonceRepository } from '@modules/auth/repositories/auth.social-nonce.repository';

@Injectable()
export class AuthSocialService {
    private readonly appleClientIds: string[];

    private readonly google: {
        client: OAuth2Client;
        clientId: string;
    } | null;

    private readonly githubClientId: string | null;
    private readonly githubClientSecret: string | null;
    private readonly githubTokenUrl: string;
    private readonly githubApiUrl: string;
    private readonly githubApiVersion: string;

    private readonly nonceLength: number;
    private readonly expiresInMs: number;

    constructor(
        private readonly configService: ConfigService,
        private readonly authSocialNonceRepository: AuthSocialNonceRepository,
        private readonly helperStringService: HelperStringService,
        private readonly helperHashService: HelperHashService,
        private readonly helperDateService: HelperDateService,
        private readonly httpClient: HttpClient
    ) {
        this.nonceLength = this.configService.get<number>(
            'auth.social.nonce.length'
        )!;
        this.expiresInMs = this.configService.get<number>(
            'auth.social.nonce.expiresInMs'
        )!;
        const googleClientId = this.configService.get<string | null>(
            'auth.social.google.clientId'
        );

        this.appleClientIds = this.configService.get<string[]>(
            'auth.social.apple.clientIds'
        )!;
        this.google = googleClientId
            ? {
                  client: new OAuth2Client(googleClientId),
                  clientId: googleClientId,
              }
            : null;
        const githubClientId = this.configService.get<string | null>(
            'auth.social.github.clientId'
        );
        const githubClientSecret = this.configService.get<string | null>(
            'auth.social.github.clientSecret'
        );

        this.githubClientId = githubClientId ?? null;
        this.githubClientSecret = githubClientSecret ?? null;
        this.githubTokenUrl = this.configService.get<string>(
            'auth.social.github.tokenUrl'
        )!;
        this.githubApiUrl = this.configService.get<string>(
            'auth.social.github.apiUrl'
        )!;
        this.githubApiVersion = this.configService.get<string>(
            'auth.social.github.apiVersion'
        )!;
    }

    private async requestGithub(
        url: string,
        options: HttpRequestOptions
    ): Promise<IAuthSocialGithubResponse> {
        try {
            const { status, headers, data } = await this.httpClient.request(
                url,
                { ...options, responseType: 'text', throwOnHttpError: false }
            );

            return { status, headers, text: data };
        } catch (err: unknown) {
            throw new AuthProviderUnavailableException(err);
        }
    }

    private assertGithubAvailable({
        status,
        headers,
    }: IAuthSocialGithubResponse): void {
        const isRateLimited =
            (status === 403 || status === 429) &&
            (headers.has(AuthSocialGithubRetryAfterHeaderName) ||
                headers.get(AuthSocialGithubRateLimitRemainingHeaderName) ===
                    '0');
        if (status >= 500 || isRateLimited) {
            throw new AuthProviderUnavailableException({ status });
        }
    }

    private parseGithub<T>(text: string): T | null {
        try {
            return JSON.parse(text) as T;
        } catch {
            return null;
        }
    }

    private async exchangeGithubCode(
        clientId: string,
        clientSecret: string,
        code: string,
        redirectUri: string,
        codeVerifier: string
    ): Promise<string> {
        const response = await this.requestGithub(this.githubTokenUrl, {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                client_id: clientId,
                client_secret: clientSecret,
                code,
                redirect_uri: redirectUri,
                code_verifier: codeVerifier,
            }),
        });
        this.assertGithubAvailable(response);

        const payload = this.parseGithub<IAuthSocialGithubToken>(response.text);
        if (payload === null) {
            throw new AppUnknownException(
                { status: response.status },
                'GitHub token response is not JSON'
            );
        }

        const {
            access_token: accessToken,
            error,
            error_description: description,
        } = payload;
        if (error) {
            const rawError = { error, description: description ?? null };
            if (AuthSocialGithubClientErrorCodes.has(error)) {
                throw new AuthSocialGithubInvalidException(rawError);
            }

            throw new AppUnknownException(
                rawError,
                'GitHub rejected the OAuth app credentials or request'
            );
        }
        if (typeof accessToken !== 'string') {
            throw new AppUnknownException(
                { status: response.status },
                'GitHub token response carries no access_token'
            );
        }

        return accessToken;
    }

    private async getGithub<T>(path: string, accessToken: string): Promise<T> {
        const response = await this.requestGithub(
            `${this.githubApiUrl}${path}`,
            {
                method: 'GET',
                headers: {
                    Authorization: `${AuthBearerScheme} ${accessToken}`,
                    Accept: 'application/vnd.github+json',
                    'X-GitHub-Api-Version': this.githubApiVersion,
                },
            }
        );
        this.assertGithubAvailable(response);

        const { status, text } = response;
        if (status === 401 || status === 403 || status === 404) {
            throw new AuthSocialGithubInvalidException({ path, status });
        }
        if (status !== 200) {
            throw new AppUnknownException(
                { path, status },
                'GitHub rejected the API request'
            );
        }

        const body = this.parseGithub<T>(text);
        if (body === null) {
            throw new AppUnknownException(
                { path, status },
                'GitHub API response is not JSON'
            );
        }

        return body;
    }

    /** Stores the SHA-256 hash of a freshly drawn nonce, deletes the expired rows in the same call, and returns the plain nonce once. */
    async createNonce(): Promise<IAuthSocialNonce> {
        const nonce = this.helperStringService.random(this.nonceLength);
        const nonceHash = this.helperHashService.sha256Hash(nonce);
        const now = this.helperDateService.now();
        const duration = this.helperDateService.createDuration({
            milliseconds: this.expiresInMs,
        });
        const expiredAt = this.helperDateService.forward(now, duration);

        await Promise.all([
            this.authSocialNonceRepository.create(nonceHash, expiredAt),
            this.authSocialNonceRepository.deleteExpired(now),
        ]);

        return { nonce, expiredAt };
    }

    /** Spends the nonce claim of a verified ID token: the one `deleteMany` statement lets only one of two concurrent calls win. */
    async consumeNonce(nonce: string | null): Promise<void> {
        if (nonce === null || nonce === '') {
            throw new AuthSocialNonceInvalidException();
        }

        const nonceHash = this.helperHashService.sha256Hash(nonce);
        const now = this.helperDateService.now();
        const consumed = await this.authSocialNonceRepository.consume(
            nonceHash,
            now
        );

        if (!consumed) {
            throw new AuthSocialNonceInvalidException();
        }
    }

    async verifyGoogle(token: string): Promise<TokenPayload> {
        if (!this.google) {
            throw new AuthSocialGoogleNotConfiguredException();
        }

        const login: LoginTicket = await this.google.client.verifyIdToken({
            idToken: token,
            audience: this.google.clientId,
        });

        const payload = login.getPayload();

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

        return payload as TokenPayload;
    }

    /** Accepts email_verified as a boolean or the string "true", the two forms Apple sends. */
    async verifyApple(token: string): Promise<VerifyAppleIdTokenResponse> {
        if (this.appleClientIds.length === 0) {
            throw new AuthSocialAppleNotConfiguredException();
        }

        const payload = await verifyAppleToken.default({
            idToken: token,
            clientId: this.appleClientIds,
        });
        if (!payload.email) {
            throw new AuthSocialAppleInvalidException(
                'Apple token payload does not contain email'
            );
        }

        if (String(payload.email_verified) !== 'true') {
            throw new AuthSocialAppleInvalidException(
                'Apple token payload does not contain verified email'
            );
        }

        return payload;
    }

    async verifyGithub(
        code: string,
        redirectUri: string,
        codeVerifier: string
    ): Promise<IAuthSocialGithubAccount> {
        const { githubClientId, githubClientSecret } = this;
        if (githubClientId === null || githubClientSecret === null) {
            throw new AuthSocialGithubNotConfiguredException();
        }

        const accessToken = await this.exchangeGithubCode(
            githubClientId,
            githubClientSecret,
            code,
            redirectUri,
            codeVerifier
        );
        const [user, emails] = await Promise.all([
            this.getGithub<IAuthSocialGithubUser>(
                AuthSocialGithubUserPath,
                accessToken
            ),
            this.getGithub<IAuthSocialGithubEmail[]>(
                AuthSocialGithubEmailsPath,
                accessToken
            ),
        ]);
        if (typeof user.id !== 'number') {
            throw new AppUnknownException(
                { path: AuthSocialGithubUserPath },
                'GitHub user response carries no id'
            );
        }

        const primary = emails.find(item => item.primary && item.verified);
        if (!primary) {
            throw new AuthSocialGithubInvalidException(
                'GitHub account has no primary verified email'
            );
        }

        return { email: primary.email, subject: String(user.id) };
    }
}
