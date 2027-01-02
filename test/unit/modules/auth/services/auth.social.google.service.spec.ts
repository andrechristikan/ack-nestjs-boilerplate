import {
    HttpClient,
    HttpNetworkError,
    HttpParseError,
    HttpTimeoutError,
} from '@nestjs/http-client';
import type { HttpResponse } from '@nestjs/http-client';
import type { TokenPayload } from 'google-auth-library';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import { EnumAuthSocialUrl } from '@modules/auth/enums/auth.enum';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import type { AuthSocialGoogleService } from '@modules/auth/services/auth.social.google.service';
import {
    buildHttpClientResponse,
    createAuthSocialGoogleService,
    stubGoogleIdTokenPayload,
} from '@test/unit/helpers/test.unit.auth.helper';

const { verifyIdTokenMock, oauth2ClientMock } = vi.hoisted(() => ({
    verifyIdTokenMock: vi.fn(),
    oauth2ClientMock: vi.fn(),
}));

vi.mock('google-auth-library', () => ({
    OAuth2Client: oauth2ClientMock,
    LoginTicket: {},
}));

describe('AuthSocialGoogleService', () => {
    const httpClient: MockProxy<HttpClient> = mock<HttpClient>();

    const dto = {
        code: 'code-jane',
        redirectUri: 'https://app.example.com/callback',
        codeVerifier: 'a'.repeat(43),
        nonce: 'plain-nonce',
    };

    const payload = {
        sub: 'subject-jane',
        email: 'jane@example.com',
        email_verified: true,
        nonce: 'plain-nonce',
    } as TokenPayload;

    const tokenBody = {
        access_token: 'ya29.access',
        id_token: 'id-token',
        refresh_token: '1//refresh',
    };

    const outageResponses: [string, HttpResponse][] = [
        ['a 500', buildHttpClientResponse(500, 'oops')],
        ['a 503', buildHttpClientResponse(503, { error: 'unavailable' })],
        ['a 429', buildHttpClientResponse(429, { error: 'rate_limit' })],
    ];

    const outageErrors: [string, Error][] = [
        [
            'a network error',
            new HttpNetworkError({
                method: 'POST',
                url: EnumAuthSocialUrl.googleToken,
                cause: new Error('connect ECONNREFUSED'),
            }),
        ],
        [
            'a timeout',
            new HttpTimeoutError({
                method: 'POST',
                url: EnumAuthSocialUrl.googleToken,
                timeoutMs: 10000,
            }),
        ],
    ];

    const unknownErrors: [string, Error][] = [
        [
            'an unparsable body',
            new HttpParseError({
                method: 'POST',
                url: EnumAuthSocialUrl.googleToken,
                status: 200,
                body: '<html>',
            }),
        ],
        ['an unexpected error', new Error('boom')],
    ];

    let service: AuthSocialGoogleService;

    beforeEach(async () => {
        oauth2ClientMock.mockImplementation(function (this: {
            verifyIdToken: typeof verifyIdTokenMock;
        }) {
            this.verifyIdToken = verifyIdTokenMock;
        });
        httpClient.post.mockResolvedValue(
            buildHttpClientResponse(200, tokenBody) as never
        );
        stubGoogleIdTokenPayload(verifyIdTokenMock, payload);

        service = await createAuthSocialGoogleService({}, httpClient);
    });

    describe('verify', () => {
        it('posts the client id, secret, code, verifier, grant type, and redirect URI as a form body to the token URL', async () => {
            await service.verify(dto);

            expect(httpClient.post).toHaveBeenCalledTimes(1);
            expect(httpClient.post).toHaveBeenCalledWith(
                EnumAuthSocialUrl.googleToken,
                {
                    body: new URLSearchParams({
                        client_id: 'google-client-id',
                        client_secret: 'google-client-secret',
                        code: 'code-jane',
                        code_verifier: 'a'.repeat(43),
                        grant_type: 'authorization_code',
                        redirect_uri: 'https://app.example.com/callback',
                    }),
                    throwOnHttpError: false,
                }
            );
        });

        it('returns the subject, email, verified flag, refresh token, and client id of the verified id token', async () => {
            const result = await service.verify(dto);

            expect(result).toEqual({
                subject: 'subject-jane',
                email: 'jane@example.com',
                emailVerified: true,
                token: '1//refresh',
                tokenClientId: 'google-client-id',
            });
            expect(oauth2ClientMock).toHaveBeenCalledWith({
                clientId: 'google-client-id',
                transporterOptions: {
                    timeout: 10000,
                    redirect: 'error',
                    retryConfig: { retry: 0 },
                },
            });
            expect(verifyIdTokenMock).toHaveBeenCalledWith({
                idToken: 'id-token',
                audience: 'google-client-id',
            });
        });

        it('returns a null token when the answer carries no refresh token', async () => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(200, {
                    access_token: 'ya29.access',
                    id_token: 'id-token',
                }) as never
            );

            const result = await service.verify(dto);

            expect(result.token).toBeNull();
        });

        it.each([
            ['the client id', { 'auth.social.google.clientId': null }],
            ['the client secret', { 'auth.social.google.clientSecret': null }],
        ])(
            'throws AuthSocialGoogleNotConfiguredException before any call when %s is null',
            async (_label, override) => {
                oauth2ClientMock.mockClear();
                const bare = await createAuthSocialGoogleService(
                    override,
                    httpClient
                );

                const rejection = bare.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode:
                        EnumAuthStatusCodeError.socialGoogleNotConfigured,
                });
                expect(httpClient.post).not.toHaveBeenCalled();
                expect(verifyIdTokenMock).not.toHaveBeenCalled();
            }
        );

        it.each(['invalid_grant', 'redirect_uri_mismatch'])(
            'throws AuthSocialGoogleInvalidException for the %s error code and verifies no id token',
            async error => {
                httpClient.post.mockResolvedValue(
                    buildHttpClientResponse(400, {
                        error,
                        error_description: 'Bad Request',
                    }) as never
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                });
                expect(verifyIdTokenMock).not.toHaveBeenCalled();
            }
        );

        it.each(['invalid_client', 'unauthorized_client', 'unknown_error'])(
            'throws AppUnknownException for the %s error code',
            async error => {
                httpClient.post.mockResolvedValue(
                    buildHttpClientResponse(401, { error }) as never
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            }
        );

        it('throws AppUnknownException with a string rawError when the answer carries no id token', async () => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(200, {
                    access_token: 'ya29.access',
                    refresh_token: '1//refresh',
                }) as never
            );

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                rawError: 'Google token response carries no id_token',
            });
            expect(verifyIdTokenMock).not.toHaveBeenCalled();
        });

        it.each([
            ['a non-string id token', { id_token: 42 }],
            ['a text body', 'Not Found'],
        ])(
            'throws AppUnknownException when the answer carries %s',
            async (_label, body) => {
                httpClient.post.mockResolvedValue(
                    buildHttpClientResponse(200, body) as never
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
                expect(verifyIdTokenMock).not.toHaveBeenCalled();
            }
        );

        it.each(outageResponses)(
            'throws AuthProviderUnavailableException when the token request answers %s',
            async (_label, response) => {
                httpClient.post.mockResolvedValue(response as never);

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.providerUnavailable,
                });
                expect(verifyIdTokenMock).not.toHaveBeenCalled();
            }
        );

        it.each(outageErrors)(
            'throws AuthProviderUnavailableException when the token request hits %s',
            async (_label, error) => {
                httpClient.post.mockRejectedValue(error);

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.providerUnavailable,
                    rawError: error,
                });
            }
        );

        it.each(unknownErrors)(
            'throws AppUnknownException when the token request hits %s',
            async (_label, error) => {
                httpClient.post.mockRejectedValue(error);

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            }
        );

        it('maps a verifyIdToken rejection to AuthSocialGoogleInvalidException carrying the cause', async () => {
            const cause = new Error('google verification failed');
            verifyIdTokenMock.mockRejectedValue(cause);

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                rawError: cause,
            });
        });

        it.each([
            [
                'an endpoint flagged unavailable',
                Object.assign(new Error('getaddrinfo ENOTFOUND'), {
                    isEndpointUnavailable: true,
                }),
            ],
            [
                'a certificate retrieval failure',
                new Error(
                    'Failed to retrieve verification certificates: request failed'
                ),
            ],
            [
                'a network error code',
                Object.assign(new Error('network down'), {
                    code: 'ECONNREFUSED',
                }),
            ],
        ])(
            'maps %s to AuthProviderUnavailableException',
            async (_label, cause) => {
                verifyIdTokenMock.mockRejectedValue(cause);

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.providerUnavailable,
                    rawError: cause,
                });
            }
        );

        it('maps a non-Error rejection to AuthSocialGoogleInvalidException', async () => {
            verifyIdTokenMock.mockRejectedValue('boom');

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                rawError: 'boom',
            });
        });

        it.each([
            [
                'no payload',
                undefined,
                'Unable to extract payload from Google token',
            ],
            [
                'no email',
                { ...payload, email: undefined },
                'Google token payload does not contain email',
            ],
            [
                'an unverified email',
                { ...payload, email_verified: false },
                'Google token payload does not contain email_verified',
            ],
            [
                'no sub',
                { ...payload, sub: '' },
                'Google token payload does not contain sub',
            ],
        ])(
            'throws AuthSocialGoogleInvalidException when the token has %s',
            async (_label, value, rawError) => {
                stubGoogleIdTokenPayload(
                    verifyIdTokenMock,
                    value as TokenPayload | undefined
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                    rawError,
                });
            }
        );

        it.each([
            ['no nonce claim', { ...payload, nonce: undefined }],
            ['a different nonce claim', { ...payload, nonce: 'other-nonce' }],
        ])(
            'throws AuthSocialNonceInvalidException when the id token carries %s',
            async (_label, value) => {
                stubGoogleIdTokenPayload(
                    verifyIdTokenMock,
                    value as TokenPayload
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialNonceInvalid,
                });
            }
        );
    });

    describe('revoke', () => {
        it('posts the token as a form body to the revoke URL', async () => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(200, {}) as never
            );

            await service.revoke('issued-client-id', '1//refresh');

            expect(httpClient.post).toHaveBeenCalledTimes(1);
            expect(httpClient.post).toHaveBeenCalledWith(
                EnumAuthSocialUrl.googleRevoke,
                {
                    body: new URLSearchParams({ token: '1//refresh' }),
                    throwOnHttpError: false,
                }
            );
        });

        it.each([200, 400])('resolves when Google answers %i', async status => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(status, {
                    error: 'invalid_token',
                }) as never
            );

            await expect(
                service.revoke('issued-client-id', '1//refresh')
            ).resolves.toBeUndefined();
        });

        it.each(outageResponses)(
            'throws AuthProviderUnavailableException when Google answers %s',
            async (_label, response) => {
                httpClient.post.mockResolvedValue(response as never);

                const rejection = service.revoke(
                    'issued-client-id',
                    '1//refresh'
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.providerUnavailable,
                });
            }
        );

        it.each(outageErrors)(
            'throws AuthProviderUnavailableException when the call hits %s',
            async (_label, error) => {
                httpClient.post.mockRejectedValue(error);

                const rejection = service.revoke(
                    'issued-client-id',
                    '1//refresh'
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.providerUnavailable,
                });
            }
        );

        it.each(unknownErrors)(
            'throws AppUnknownException when the call hits %s',
            async (_label, error) => {
                httpClient.post.mockRejectedValue(error);

                const rejection = service.revoke(
                    'issued-client-id',
                    '1//refresh'
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            }
        );

        it.each([201, 401, 403, 404])(
            'throws AppUnknownException when Google answers %i',
            async status => {
                httpClient.post.mockResolvedValue(
                    buildHttpClientResponse(status, {
                        error: 'unexpected',
                    }) as never
                );

                const rejection = service.revoke(
                    'issued-client-id',
                    '1//refresh'
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            }
        );
    });
});
