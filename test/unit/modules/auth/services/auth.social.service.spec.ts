import type { TokenPayload } from 'google-auth-library';
import type { AuthSocialService } from '@modules/auth/services/auth.social.service';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import type { AuthSocialNonce } from '@generated/prisma-client/client';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';
import {
    buildAuthSocialServiceDoubles,
    buildGithubResponse,
    createAuthSocialService,
    expectNoGithubSecretLeak,
    stubGithubResponses,
} from '@test/unit/helpers/test.unit.auth.helper';

const { verifyIdTokenMock, oauth2ClientMock, verifyAppleMock } = vi.hoisted(
    () => ({
        verifyIdTokenMock: vi.fn(),
        oauth2ClientMock: vi.fn(),
        verifyAppleMock: vi.fn(),
    })
);

vi.mock('google-auth-library', () => ({
    OAuth2Client: oauth2ClientMock.mockImplementation(function (this: {
        verifyIdToken: typeof verifyIdTokenMock;
    }) {
        this.verifyIdToken = verifyIdTokenMock;
    }),
    LoginTicket: {},
}));

vi.mock('verify-apple-id-token', () => ({
    default: { default: verifyAppleMock },
}));

describe('AuthSocialService', () => {
    const doubles = buildAuthSocialServiceDoubles();
    let service: AuthSocialService;

    beforeEach(async () => {
        oauth2ClientMock.mockImplementation(function (this: {
            verifyIdToken: typeof verifyIdTokenMock;
        }) {
            this.verifyIdToken = verifyIdTokenMock;
        });

        service = await createAuthSocialService({}, doubles);
    });

    describe('verifyGoogle', () => {
        it('constructs the Google client with the configured id only', () => {
            expect(oauth2ClientMock).toHaveBeenCalledWith('google-client-id');
        });

        it('builds no Google client when no client id is configured', async () => {
            oauth2ClientMock.mockClear();

            await createAuthSocialService({
                'auth.social.google.clientId': null,
            });

            expect(oauth2ClientMock).not.toHaveBeenCalled();
        });

        it('throws AuthSocialGoogleNotConfiguredException before verifying when no client id is configured', async () => {
            const bare = await createAuthSocialService({
                'auth.social.google.clientId': null,
            });

            const rejection = bare.verifyGoogle('id-token');

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGoogleNotConfigured,
            });
            expect(verifyIdTokenMock).not.toHaveBeenCalled();
        });

        it('returns the verified payload', async () => {
            const payload = {
                email: 'jane@example.com',
                email_verified: true,
            } as TokenPayload;
            verifyIdTokenMock.mockResolvedValue({
                getPayload: vi.fn().mockReturnValue(payload),
            });

            const result = await service.verifyGoogle('id-token');

            expect(result).toBe(payload);
            expect(verifyIdTokenMock).toHaveBeenCalledWith({
                idToken: 'id-token',
                audience: 'google-client-id',
            });
        });

        it('throws when the token carries no payload', async () => {
            verifyIdTokenMock.mockResolvedValue({
                getPayload: vi.fn().mockReturnValue(undefined),
            });

            const rejection = service.verifyGoogle('id-token');

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                rawError: 'Unable to extract payload from Google token',
            });
        });

        it('throws when the payload has no email', async () => {
            verifyIdTokenMock.mockResolvedValue({
                getPayload: vi.fn().mockReturnValue({} as TokenPayload),
            });

            const rejection = service.verifyGoogle('id-token');

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                rawError: 'Google token payload does not contain email',
            });
        });

        it('throws when the payload email is not verified', async () => {
            verifyIdTokenMock.mockResolvedValue({
                getPayload: vi.fn().mockReturnValue({
                    email: 'jane@example.com',
                    email_verified: false,
                } as TokenPayload),
            });

            const rejection = service.verifyGoogle('id-token');

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
                rawError:
                    'Google token payload does not contain email_verified',
            });
        });
    });

    describe('verifyApple', () => {
        const appleResponse = {
            email: 'jane@example.com',
            email_verified: true,
        };

        it('verifies with every id of the list as an accepted audience', async () => {
            const listed = await createAuthSocialService({
                'auth.social.apple.clientIds': ['first-id', 'second-id'],
            });
            verifyAppleMock.mockResolvedValue(appleResponse);

            await listed.verifyApple('id-token');

            expect(verifyAppleMock).toHaveBeenCalledWith({
                idToken: 'id-token',
                clientId: ['first-id', 'second-id'],
            });
        });

        it('throws AuthSocialAppleNotConfiguredException before verifying when the client id list is empty', async () => {
            const bare = await createAuthSocialService({
                'auth.social.apple.clientIds': [],
            });

            const rejection = bare.verifyApple('id-token');

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialAppleNotConfigured,
            });
            expect(verifyAppleMock).not.toHaveBeenCalled();
        });

        it('verifies the Apple id token with both configured client ids', async () => {
            verifyAppleMock.mockResolvedValue(appleResponse);

            const result = await service.verifyApple('id-token');

            expect(result).toBe(appleResponse);
            expect(verifyAppleMock).toHaveBeenCalledWith({
                idToken: 'id-token',
                clientId: ['apple-client-id', 'apple-sign-in-client-id'],
            });
        });

        it('accepts an email_verified claim Apple sends as the string "true"', async () => {
            const response = { ...appleResponse, email_verified: 'true' };
            verifyAppleMock.mockResolvedValue(response);

            const result = await service.verifyApple('id-token');

            expect(result).toBe(response);
        });

        it.each([
            ['no email', { email_verified: true }],
            ['an empty email', { email: '', email_verified: true }],
            ['no email_verified', { email: 'jane@example.com' }],
            [
                'email_verified false',
                { email: 'jane@example.com', email_verified: false },
            ],
            [
                'email_verified the string "false"',
                { email: 'jane@example.com', email_verified: 'false' },
            ],
        ])(
            'throws AuthSocialAppleInvalidException when the token has %s',
            async (_label, response) => {
                verifyAppleMock.mockResolvedValue(response);

                const rejection = service.verifyApple('id-token');

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialAppleInvalid,
                });
            }
        );
    });

    describe('verifyGithub', () => {
        const code = 'github-code';
        const redirectUri = 'https://app.example.com/callback';
        const codeVerifier = 'v'.repeat(43);
        const tokenUrl = 'https://github.test/login/oauth/access_token';
        const userUrl = 'https://api.github.test/user';
        const emailsUrl = 'https://api.github.test/user/emails';
        const tokenResponse = buildGithubResponse({
            access_token: 'github-access-token',
        });
        const userResponse = buildGithubResponse({ id: 583231 });
        const emailsResponse = buildGithubResponse([
            { email: 'old@example.com', primary: false, verified: true },
            { email: 'jane@example.com', primary: true, verified: true },
        ]);

        beforeEach(() => {
            stubGithubResponses(
                doubles.httpClient,
                tokenResponse,
                userResponse,
                emailsResponse
            );
        });

        it('throws AuthSocialGithubNotConfiguredException before any call when the client id is null', async () => {
            const bare = await createAuthSocialService(
                { 'auth.social.github.clientId': null },
                doubles
            );

            const rejection = bare.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubNotConfigured,
            });
            expect(doubles.httpClient.request).not.toHaveBeenCalled();
        });

        it('throws AuthSocialGithubNotConfiguredException when the client secret is null', async () => {
            const bare = await createAuthSocialService(
                { 'auth.social.github.clientSecret': null },
                doubles
            );

            const rejection = bare.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubNotConfigured,
            });
            expect(doubles.httpClient.request).not.toHaveBeenCalled();
        });

        it('posts the code, secret, and verifier in the token request body', async () => {
            await service.verifyGithub(code, redirectUri, codeVerifier);

            expect(doubles.httpClient.request).toHaveBeenCalledWith(tokenUrl, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams({
                    client_id: 'github-client-id',
                    client_secret: 'github-client-secret',
                    code,
                    redirect_uri: redirectUri,
                    code_verifier: codeVerifier,
                }),
                responseType: 'text',
                throwOnHttpError: false,
            });
        });

        it('reads the user and the emails with the bearer token and the API version header', async () => {
            await service.verifyGithub(code, redirectUri, codeVerifier);

            const options = {
                method: 'GET',
                headers: {
                    Authorization: 'Bearer github-access-token',
                    Accept: 'application/vnd.github+json',
                    'X-GitHub-Api-Version': '2026-03-10',
                },
                responseType: 'text',
                throwOnHttpError: false,
            };
            expect(doubles.httpClient.request).toHaveBeenCalledTimes(3);
            expect(doubles.httpClient.request).toHaveBeenCalledWith(
                userUrl,
                options
            );
            expect(doubles.httpClient.request).toHaveBeenCalledWith(
                emailsUrl,
                options
            );
        });

        it('returns the account id as the subject and the primary verified email', async () => {
            const result = await service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            expect(result).toEqual({
                email: 'jane@example.com',
                subject: '583231',
            });
        });

        it('throws AuthSocialGithubInvalidException when no email is primary and verified', async () => {
            stubGithubResponses(
                doubles.httpClient,
                tokenResponse,
                userResponse,
                buildGithubResponse([
                    {
                        email: 'jane@example.com',
                        primary: true,
                        verified: false,
                    },
                    {
                        email: 'old@example.com',
                        primary: false,
                        verified: true,
                    },
                ])
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
                rawError: 'GitHub account has no primary verified email',
            });
        });

        it('throws AppUnknownException when the user response carries no numeric id', async () => {
            stubGithubResponses(
                doubles.httpClient,
                tokenResponse,
                buildGithubResponse({ login: 'jane' }),
                emailsResponse
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                description: 'GitHub user response carries no id',
            });
        });

        it.each([
            'bad_verification_code',
            'redirect_uri_mismatch',
            'unverified_user_email',
            'invalid_grant',
        ])(
            'throws AuthSocialGithubInvalidException for the %s token error',
            async error => {
                stubGithubResponses(
                    doubles.httpClient,
                    buildGithubResponse({
                        error,
                        error_description: 'refused',
                    }),
                    userResponse,
                    emailsResponse
                );

                const rejection = service.verifyGithub(
                    code,
                    redirectUri,
                    codeVerifier
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
                    rawError: { error, description: 'refused' },
                });
                expect(doubles.httpClient.request).toHaveBeenCalledTimes(1);
            }
        );

        it('throws AppUnknownException with a null description for any other token error and leaks no secret', async () => {
            stubGithubResponses(
                doubles.httpClient,
                buildGithubResponse({ error: 'incorrect_client_credentials' }),
                userResponse,
                emailsResponse
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                description:
                    'GitHub rejected the OAuth app credentials or request',
                rawError: {
                    error: 'incorrect_client_credentials',
                    description: null,
                },
            });
            await expectNoGithubSecretLeak(rejection, [
                'github-client-secret',
                code,
                codeVerifier,
            ]);
        });

        it('throws AppUnknownException when the token response carries no access_token', async () => {
            stubGithubResponses(
                doubles.httpClient,
                buildGithubResponse({ scope: 'user:email' }),
                userResponse,
                emailsResponse
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                description: 'GitHub token response carries no access_token',
                rawError: { status: 200 },
            });
        });

        it('throws AppUnknownException when the token body is not JSON', async () => {
            stubGithubResponses(
                doubles.httpClient,
                { ...tokenResponse, data: '<html>' },
                userResponse,
                emailsResponse
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                description: 'GitHub token response is not JSON',
            });
        });

        it('throws AppUnknownException when an API body is not JSON', async () => {
            stubGithubResponses(
                doubles.httpClient,
                tokenResponse,
                userResponse,
                { ...emailsResponse, data: '<html>' }
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                description: 'GitHub API response is not JSON',
                rawError: { path: '/user/emails', status: 200 },
            });
        });

        it.each([401, 403, 404])(
            'throws AuthSocialGithubInvalidException for an emails %s',
            async status => {
                stubGithubResponses(
                    doubles.httpClient,
                    tokenResponse,
                    userResponse,
                    buildGithubResponse({ message: 'refused' }, status)
                );

                const rejection = service.verifyGithub(
                    code,
                    redirectUri,
                    codeVerifier
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
                    rawError: { path: '/user/emails', status },
                });
            }
        );

        it('throws AppUnknownException for a user 410', async () => {
            stubGithubResponses(
                doubles.httpClient,
                tokenResponse,
                buildGithubResponse({ message: 'gone' }, 410),
                emailsResponse
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
                description: 'GitHub rejected the API request',
                rawError: { path: '/user', status: 410 },
            });
        });

        it('throws AuthProviderUnavailableException for a 502 token response', async () => {
            stubGithubResponses(
                doubles.httpClient,
                { ...tokenResponse, status: 502, data: '<html>' },
                userResponse,
                emailsResponse
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.providerUnavailable,
                rawError: { status: 502 },
            });
        });

        it('throws AuthProviderUnavailableException for a 429 with retry-after on the token request', async () => {
            stubGithubResponses(
                doubles.httpClient,
                buildGithubResponse({ message: 'slow down' }, 429, {
                    'retry-after': '60',
                }),
                userResponse,
                emailsResponse
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.providerUnavailable,
                rawError: { status: 429 },
            });
        });

        it('throws AuthProviderUnavailableException for a rate-limited 403 on the emails request', async () => {
            stubGithubResponses(
                doubles.httpClient,
                tokenResponse,
                userResponse,
                buildGithubResponse({ message: 'rate limit' }, 403, {
                    'x-ratelimit-remaining': '0',
                })
            );

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.providerUnavailable,
                rawError: { status: 403 },
            });
        });

        it('wraps a failed request as AuthProviderUnavailableException', async () => {
            const failure = new Error('connect ECONNREFUSED');
            doubles.httpClient.request.mockRejectedValue(failure);

            const rejection = service.verifyGithub(
                code,
                redirectUri,
                codeVerifier
            );

            await expect(rejection).rejects.toMatchObject({
                module: 'auth',
                statusCode: EnumAuthStatusCodeError.providerUnavailable,
                rawError: failure,
            });
        });
    });

    describe('createNonce', () => {
        const plainNonceHash =
            '76446287817df20d048286fd6b1925d284e82de8587c861216d0ca6c30475a90';
        const now = new Date('2026-01-01T00:00:00.000Z');
        const expiredAt = new Date('2026-01-01T00:05:00.000Z');
        const row: AuthSocialNonce = {
            id: '64b7f0c2a1b2c3d4e5f60718',
            nonceHash: plainNonceHash,
            expiredAt,
            createdAt: now,
            createdBy: null,
        };

        beforeAll(() => {
            vi.useFakeTimers();
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        beforeEach(() => {
            vi.setSystemTime(now);
            vi.spyOn(service['helperStringService'], 'random').mockReturnValue(
                'plain-nonce'
            );
            doubles.authSocialNonceRepository.create.mockResolvedValue(row);
            doubles.authSocialNonceRepository.deleteExpired.mockResolvedValue(
                0
            );
        });

        it('stores the hash of the nonce it returns with the clock plus the configured lifetime', async () => {
            const result = await service.createNonce();

            expect(result).toEqual({ nonce: 'plain-nonce', expiredAt });
            expect(service['helperStringService'].random).toHaveBeenCalledWith(
                32
            );
            expect(
                doubles.authSocialNonceRepository.create
            ).toHaveBeenCalledWith(plainNonceHash, expiredAt);
        });

        it('never hands the plain nonce to the repository', async () => {
            await service.createNonce();

            expect(
                doubles.authSocialNonceRepository.create
            ).not.toHaveBeenCalledWith('plain-nonce', expect.anything());
        });

        it('deletes the rows expired before the clock', async () => {
            await service.createNonce();

            expect(
                doubles.authSocialNonceRepository.deleteExpired
            ).toHaveBeenCalledWith(now);
        });

        it('rejects when the row cannot be created', async () => {
            const failure = new Error('create failed');
            doubles.authSocialNonceRepository.create.mockRejectedValue(failure);

            await expect(service.createNonce()).rejects.toBe(failure);
        });

        it('rejects when the expired rows cannot be deleted', async () => {
            const failure = new Error('delete failed');
            doubles.authSocialNonceRepository.deleteExpired.mockRejectedValue(
                failure
            );

            await expect(service.createNonce()).rejects.toBe(failure);
        });
    });

    describe('consumeNonce', () => {
        const now = new Date('2026-01-01T00:00:00.000Z');
        const nonceInvalid = {
            module: 'auth',
            statusCode: EnumAuthStatusCodeError.socialNonceInvalid,
        };

        const plainNonceHash =
            '76446287817df20d048286fd6b1925d284e82de8587c861216d0ca6c30475a90';

        beforeAll(() => {
            vi.useFakeTimers();
        });

        afterAll(() => {
            vi.useRealTimers();
        });

        beforeEach(() => {
            vi.setSystemTime(now);
        });

        it('consumes the hash of the claim with the clock and resolves on true', async () => {
            doubles.authSocialNonceRepository.consume.mockResolvedValue(true);

            await expect(
                service.consumeNonce('plain-nonce')
            ).resolves.toBeUndefined();

            expect(
                doubles.authSocialNonceRepository.consume
            ).toHaveBeenCalledWith(plainNonceHash, now);
        });

        it('rejects with AuthSocialNonceInvalidException when no row was consumed', async () => {
            doubles.authSocialNonceRepository.consume.mockResolvedValue(false);

            await expect(
                service.consumeNonce('plain-nonce')
            ).rejects.toMatchObject(nonceInvalid);
        });

        it.each([null, ''])(
            'rejects with AuthSocialNonceInvalidException and runs no statement for %j',
            async claim => {
                await expect(service.consumeNonce(claim)).rejects.toMatchObject(
                    nonceInvalid
                );

                expect(
                    doubles.authSocialNonceRepository.consume
                ).not.toHaveBeenCalled();
            }
        );

        it('rejects when the statement fails', async () => {
            const failure = new Error('consume failed');
            doubles.authSocialNonceRepository.consume.mockRejectedValue(
                failure
            );

            await expect(service.consumeNonce('plain-nonce')).rejects.toBe(
                failure
            );
        });
    });
});
