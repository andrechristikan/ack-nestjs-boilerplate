import {
    HttpClient,
    HttpNetworkError,
    HttpParseError,
    HttpTimeoutError,
} from '@nestjs/http-client';
import type { HttpResponse } from '@nestjs/http-client';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import { EnumRequestHeader } from '@common/request/enums/request.enum';
import { EnumResponseHeader } from '@common/response/enums/response.enum';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import type { AuthSocialGithubService } from '@modules/auth/services/auth.social.github.service';
import { AuthSocialGithubApiVersion } from '@modules/auth/constants/auth.constant';
import {
    EnumAuthHeader,
    EnumAuthSocialUrl,
} from '@modules/auth/enums/auth.enum';
import {
    buildHttpClientResponse,
    createAuthSocialGithubService,
    stubGithubReadRejection,
    stubGithubReads,
} from '@test/unit/helpers/test.unit.auth.helper';

describe('AuthSocialGithubService', () => {
    const httpClient: MockProxy<HttpClient> = mock<HttpClient>();

    const dto = {
        code: 'code-jane',
        redirectUri: 'https://app.example.com/callback',
        codeVerifier: 'a'.repeat(43),
        nonce: 'plain-nonce',
    };

    const outageResponses: [string, HttpResponse][] = [
        ['a 500', buildHttpClientResponse(500, 'oops')],
        ['a 503', buildHttpClientResponse(503, { message: 'down' })],
        [
            'a 403 with retry-after',
            buildHttpClientResponse(
                403,
                { message: 'secondary rate limit' },
                { [EnumResponseHeader.retryAfter]: '60' }
            ),
        ],
        [
            'a 403 with no requests remaining',
            buildHttpClientResponse(
                403,
                { message: 'rate limit exceeded' },
                { [EnumResponseHeader.rateLimitRemaining]: '0' }
            ),
        ],
        [
            'a 429 with retry-after',
            buildHttpClientResponse(
                429,
                { message: 'too many requests' },
                { [EnumResponseHeader.retryAfter]: '60' }
            ),
        ],
    ];

    const outageErrors: [string, Error][] = [
        [
            'a network error',
            new HttpNetworkError({
                method: 'GET',
                url: EnumAuthSocialUrl.githubUser,
                cause: new Error('connect ECONNREFUSED'),
            }),
        ],
        [
            'a timeout',
            new HttpTimeoutError({
                method: 'GET',
                url: EnumAuthSocialUrl.githubUser,
                timeoutMs: 10000,
            }),
        ],
    ];

    const unknownErrors: [string, Error][] = [
        [
            'an unparsable body',
            new HttpParseError({
                method: 'GET',
                url: EnumAuthSocialUrl.githubUser,
                status: 200,
                body: '<html>',
            }),
        ],
        ['an unexpected error', new Error('boom')],
    ];

    let service: AuthSocialGithubService;

    beforeEach(async () => {
        service = await createAuthSocialGithubService({}, httpClient);
    });

    describe('revoke', () => {
        it('deletes the grant of the token client id with Basic auth over the configured credentials and the token in the body', async () => {
            httpClient.delete.mockResolvedValue(
                buildHttpClientResponse(204, undefined) as never
            );

            await service.revoke('issued-client-id', 'gho_token');

            expect(httpClient.delete).toHaveBeenCalledWith(
                'https://api.github.com/applications/issued-client-id/grant',
                {
                    headers: {
                        [EnumRequestHeader.authorization]: `Basic ${Buffer.from('github-client-id:github-client-secret').toString('base64')}`,
                        [EnumRequestHeader.accept]:
                            'application/vnd.github+json',
                        [EnumAuthHeader.githubApiVersion]:
                            AuthSocialGithubApiVersion,
                    },
                    json: { access_token: 'gho_token' },
                    throwOnHttpError: false,
                }
            );
        });

        it.each([204, 404, 422])(
            'resolves when GitHub answers %i',
            async status => {
                httpClient.delete.mockResolvedValue(
                    buildHttpClientResponse(status, undefined) as never
                );

                await expect(
                    service.revoke('issued-client-id', 'gho_token')
                ).resolves.toBeUndefined();
            }
        );

        it.each(outageResponses)(
            'throws AuthProviderUnavailableException when GitHub answers %s',
            async (_label, response) => {
                httpClient.delete.mockResolvedValue(response as never);

                const rejection = service.revoke(
                    'issued-client-id',
                    'gho_token'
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
                httpClient.delete.mockRejectedValue(error);

                const rejection = service.revoke(
                    'issued-client-id',
                    'gho_token'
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
                httpClient.delete.mockRejectedValue(error);

                const rejection = service.revoke(
                    'issued-client-id',
                    'gho_token'
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            }
        );

        it.each([200, 400, 401, 403])(
            'throws AppUnknownException when GitHub answers %i',
            async status => {
                httpClient.delete.mockResolvedValue(
                    buildHttpClientResponse(status, {
                        message: 'unexpected',
                    }) as never
                );

                const rejection = service.revoke(
                    'issued-client-id',
                    'gho_token'
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            }
        );

        it('throws AuthSocialGithubNotConfiguredException with a null client id and calls the client not at all', async () => {
            service = await createAuthSocialGithubService(
                { 'auth.social.github.clientId': null },
                httpClient
            );

            const rejection = service.revoke('issued-client-id', 'gho_token');

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubNotConfigured,
            });
            expect(httpClient.delete).not.toHaveBeenCalled();
        });
    });

    describe('verify', () => {
        it('throws AuthSocialGithubNotConfiguredException with a null client secret and calls the client not at all', async () => {
            service = await createAuthSocialGithubService(
                { 'auth.social.github.clientSecret': null },
                httpClient
            );

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubNotConfigured,
            });
            expect(httpClient.post).not.toHaveBeenCalled();
            expect(httpClient.get).not.toHaveBeenCalled();
        });

        it('throws AuthSocialGithubNotConfiguredException with a null client id and calls the client not at all', async () => {
            service = await createAuthSocialGithubService(
                { 'auth.social.github.clientId': null },
                httpClient
            );

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubNotConfigured,
            });
            expect(httpClient.post).not.toHaveBeenCalled();
        });

        it.each([
            ['on a 200', 200],
            ['on a 400', 400],
        ])(
            'throws AuthSocialGithubInvalidException for a client error code %s',
            async (_label, status) => {
                httpClient.post.mockResolvedValue(
                    buildHttpClientResponse(status, {
                        error: 'bad_verification_code',
                        error_description: 'The code passed is incorrect',
                    }) as never
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
                });
                expect(httpClient.get).not.toHaveBeenCalled();
            }
        );

        it('throws AuthSocialGithubInvalidException for the redirect_uri_mismatch error code', async () => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(200, {
                    error: 'redirect_uri_mismatch',
                }) as never
            );

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
            });
        });

        it('throws AuthSocialGithubEmailUnverifiedException for the unverified_user_email error code', async () => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(200, {
                    error: 'unverified_user_email',
                }) as never
            );

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubEmailUnverified,
            });
            expect(httpClient.get).not.toHaveBeenCalled();
        });

        it.each(['incorrect_client_credentials', 'unknown_error'])(
            'throws AppUnknownException for the %s error code',
            async error => {
                httpClient.post.mockResolvedValue(
                    buildHttpClientResponse(200, { error }) as never
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            }
        );

        it('throws AppUnknownException when the answer carries no access token', async () => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(200, { token_type: 'bearer' }) as never
            );

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
            });
        });

        it('throws AppUnknownException when the answer is a text body', async () => {
            httpClient.post.mockResolvedValue(
                buildHttpClientResponse(404, 'Not Found') as never
            );

            const rejection = service.verify(dto);

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
            });
        });

        describe('when the provider is unavailable', () => {
            it.each(outageResponses)(
                'throws AuthProviderUnavailableException when the token request answers %s',
                async (_label, response) => {
                    httpClient.post.mockResolvedValue(response as never);

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'auth',
                        statusCode: EnumAuthStatusCodeError.providerUnavailable,
                    });
                    expect(httpClient.get).not.toHaveBeenCalled();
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
        });

        describe('with an access token', () => {
            const emails = [
                { email: 'other@example.com', primary: false, verified: true },
                { email: 'draft@example.com', primary: true, verified: false },
                { email: 'jane@example.com', primary: true, verified: true },
            ];

            beforeEach(() => {
                httpClient.post.mockResolvedValue(
                    buildHttpClientResponse(200, {
                        access_token: 'gho_token',
                    }) as never
                );
                stubGithubReads(
                    httpClient,
                    buildHttpClientResponse(200, { id: 583231 }),
                    buildHttpClientResponse(200, emails)
                );
            });

            it('returns the subject, the primary verified email, the access token, and the client id', async () => {
                const result = await service.verify(dto);

                expect(result).toEqual({
                    subject: '583231',
                    email: 'jane@example.com',
                    emailVerified: true,
                    token: 'gho_token',
                    tokenClientId: 'github-client-id',
                });
            });

            it('posts the form to the token URL with the JSON accept header and no throw on an HTTP error', async () => {
                await service.verify(dto);

                expect(httpClient.post).toHaveBeenCalledTimes(1);
                expect(httpClient.post).toHaveBeenCalledWith(
                    EnumAuthSocialUrl.githubToken,
                    {
                        body: new URLSearchParams({
                            client_id: 'github-client-id',
                            client_secret: 'github-client-secret',
                            code: 'code-jane',
                            redirect_uri: 'https://app.example.com/callback',
                            code_verifier: 'a'.repeat(43),
                        }),
                        headers: {
                            [EnumRequestHeader.accept]: 'application/json',
                        },
                        throwOnHttpError: false,
                    }
                );
            });

            it('reads the user and the emails with the bearer token and the GitHub headers', async () => {
                await service.verify(dto);

                const headers = {
                    [EnumRequestHeader.authorization]: 'Bearer gho_token',
                    [EnumRequestHeader.accept]: 'application/vnd.github+json',
                    [EnumAuthHeader.githubApiVersion]:
                        AuthSocialGithubApiVersion,
                };
                expect(httpClient.get).toHaveBeenCalledTimes(2);
                expect(httpClient.get).toHaveBeenCalledWith(
                    EnumAuthSocialUrl.githubUser,
                    { headers, throwOnHttpError: false }
                );
                expect(httpClient.get).toHaveBeenCalledWith(
                    EnumAuthSocialUrl.githubUserEmails,
                    { headers, throwOnHttpError: false }
                );
            });

            it('throws AuthSocialGithubEmailUnverifiedException when no email is primary and verified', async () => {
                stubGithubReads(
                    httpClient,
                    buildHttpClientResponse(200, { id: 583231 }),
                    buildHttpClientResponse(200, emails.slice(0, 2))
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode:
                        EnumAuthStatusCodeError.socialGithubEmailUnverified,
                });
            });

            it.each([
                ['no id', {}],
                ['a string id', { id: '583231' }],
                ['a text body', 'oops'],
            ])(
                'throws AppUnknownException when the user answer carries %s',
                async (_label, body) => {
                    stubGithubReads(
                        httpClient,
                        buildHttpClientResponse(200, body),
                        buildHttpClientResponse(200, emails)
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'app',
                        statusCode: EnumAppStatusCodeError.unknown,
                    });
                }
            );

            it('throws AppUnknownException when the emails answer is no list', async () => {
                stubGithubReads(
                    httpClient,
                    buildHttpClientResponse(200, { id: 583231 }),
                    buildHttpClientResponse(200, { message: 'oops' })
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            });

            it.each([401, 403, 404])(
                'throws AuthSocialGithubInvalidException when the user read answers %i without a rate signal',
                async status => {
                    stubGithubReads(
                        httpClient,
                        buildHttpClientResponse(status, { message: 'denied' }),
                        buildHttpClientResponse(200, emails)
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'auth',
                        statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
                    });
                }
            );

            it.each([401, 403, 404])(
                'throws AuthSocialGithubInvalidException when the emails read answers %i without a rate signal',
                async status => {
                    stubGithubReads(
                        httpClient,
                        buildHttpClientResponse(200, { id: 583231 }),
                        buildHttpClientResponse(status, { message: 'denied' })
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'auth',
                        statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
                    });
                }
            );

            it.each(outageResponses)(
                'throws AuthProviderUnavailableException when the user read answers %s',
                async (_label, response) => {
                    stubGithubReads(
                        httpClient,
                        response,
                        buildHttpClientResponse(200, emails)
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'auth',
                        statusCode: EnumAuthStatusCodeError.providerUnavailable,
                    });
                }
            );

            it.each(outageResponses)(
                'throws AuthProviderUnavailableException when the emails read answers %s',
                async (_label, response) => {
                    stubGithubReads(
                        httpClient,
                        buildHttpClientResponse(200, { id: 583231 }),
                        response
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'auth',
                        statusCode: EnumAuthStatusCodeError.providerUnavailable,
                    });
                }
            );

            it.each(outageErrors)(
                'throws AuthProviderUnavailableException when the user read hits %s',
                async (_label, error) => {
                    stubGithubReadRejection(
                        httpClient,
                        EnumAuthSocialUrl.githubUser,
                        error
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'auth',
                        statusCode: EnumAuthStatusCodeError.providerUnavailable,
                    });
                }
            );

            it.each(outageErrors)(
                'throws AuthProviderUnavailableException when the emails read hits %s',
                async (_label, error) => {
                    stubGithubReadRejection(
                        httpClient,
                        EnumAuthSocialUrl.githubUserEmails,
                        error
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'auth',
                        statusCode: EnumAuthStatusCodeError.providerUnavailable,
                    });
                }
            );

            it.each(unknownErrors)(
                'throws AppUnknownException when a read hits %s',
                async (_label, error) => {
                    stubGithubReadRejection(
                        httpClient,
                        EnumAuthSocialUrl.githubUser,
                        error
                    );

                    const rejection = service.verify(dto);

                    await expect(rejection).rejects.toMatchObject({
                        module: 'app',
                        statusCode: EnumAppStatusCodeError.unknown,
                    });
                }
            );

            it('throws AppUnknownException when a read answers another non-success status', async () => {
                stubGithubReads(
                    httpClient,
                    buildHttpClientResponse(422, { message: 'invalid' }),
                    buildHttpClientResponse(200, emails)
                );

                const rejection = service.verify(dto);

                await expect(rejection).rejects.toMatchObject({
                    module: 'app',
                    statusCode: EnumAppStatusCodeError.unknown,
                });
            });
        });
    });
});
