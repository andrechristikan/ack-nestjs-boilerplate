import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AuthSocialGoogleGuard } from '@modules/auth/guards/social/auth.social.google.guard';
import { AuthService } from '@modules/auth/services/auth.service';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import { AuthSocialGoogleInvalidException } from '@modules/auth/exceptions/auth.social-google-invalid.exception';
import type { IRequestApp } from '@common/request/interfaces/request.interface';
import { AuthSocialContextStoreKey } from '@modules/auth/constants/auth.constant';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IAuthSocialContext } from '@modules/auth/interfaces/auth.interface';
import { buildHttpExecutionContext } from '@test/unit/helpers/test.unit.execution-context.helper';

describe('AuthSocialGoogleGuard', () => {
    const authService: MockProxy<AuthService> = mock<AuthService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();

    const providerFields = {
        code: 'code-jane',
        redirectUri: 'https://app.example.com/callback',
        codeVerifier: 'a'.repeat(43),
        nonce: 'plain-nonce',
    };
    const body = {
        username: 'developer123',
        name: 'jane doe',
        countryId: '019b0000-0000-7000-8000-000000000012',
        marketing: true,
        cookies: true,
        from: 'website',
        device: { fingerprint: 'abc123def456ghi789jkl012mno345pq' },
        ...providerFields,
    };

    let guard: AuthSocialGoogleGuard;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthSocialGoogleGuard,
                { provide: AuthService, useValue: authService },
                {
                    provide: RequestStoreService,
                    useValue: requestStoreService,
                },
            ],
        }).compile();

        guard = module.get(AuthSocialGoogleGuard);
    });

    describe('canActivate', () => {
        it('validates the four provider fields of a full sign-up body and stores the social context', async () => {
            const request: MockProxy<IRequestApp> = mock<IRequestApp>();
            request.body = body;
            const authContext: IAuthSocialContext = {
                email: 'jane@example.com',
                emailVerified: true,
                subject: 'subject-jane',
                token: '1//refresh',
                tokenClientId: 'google-client-id',
            };
            authService.validateOauthGoogle.mockResolvedValue(authContext);

            const result = await guard.canActivate(
                buildHttpExecutionContext(request)
            );

            expect(result).toBe(true);
            expect(authService.validateOauthGoogle).toHaveBeenCalledWith(
                providerFields
            );
            expect(requestStoreService.set).toHaveBeenCalledWith(
                AuthSocialContextStoreKey,
                authContext
            );
        });

        it.each([
            ['no code', { ...body, code: undefined }],
            [
                'a 42-character code verifier',
                { ...body, codeVerifier: 'a'.repeat(42) },
            ],
            [
                'a code verifier holding a plus sign',
                { ...body, codeVerifier: `${'a'.repeat(42)}+` },
            ],
            ['no nonce', { ...body, nonce: undefined }],
            ['a redirect URI that is no URL', { ...body, redirectUri: 'nope' }],
            ['no body', undefined],
        ])(
            'throws AuthSocialGoogleRequiredException for %s and calls the service not at all',
            async (_label, requestBody) => {
                const request: MockProxy<IRequestApp> = mock<IRequestApp>();
                request.body = requestBody;

                const rejection = guard.canActivate(
                    buildHttpExecutionContext(request)
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialGoogleRequired,
                });
                expect(authService.validateOauthGoogle).not.toHaveBeenCalled();
                expect(requestStoreService.set).not.toHaveBeenCalled();
            }
        );

        it('writes no context when the validation rejects', async () => {
            const request: MockProxy<IRequestApp> = mock<IRequestApp>();
            request.body = body;
            const invalid = new AuthSocialGoogleInvalidException('bad code');
            authService.validateOauthGoogle.mockRejectedValue(invalid);

            const rejection = guard.canActivate(
                buildHttpExecutionContext(request)
            );

            await expect(rejection).rejects.toBe(invalid);
            expect(requestStoreService.set).not.toHaveBeenCalled();
        });
    });
});
