import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AuthSocialGithubGuard } from '@modules/auth/guards/social/auth.social.github.guard';
import { AuthService } from '@modules/auth/services/auth.service';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import type { IRequestApp } from '@common/request/interfaces/request.interface';
import { AuthSocialContextStoreKey } from '@modules/auth/constants/auth.constant';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IAuthSocialContext } from '@modules/auth/interfaces/auth.interface';
import { buildHttpExecutionContext } from '@test/unit/helpers/test.unit.execution-context.helper';

describe('AuthSocialGithubGuard', () => {
    const authService: MockProxy<AuthService> = mock<AuthService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();
    const body = {
        code: 'github-code',
        redirectUri: 'https://app.example.com/callback',
        codeVerifier: 'a'.repeat(43),
    };

    let guard: AuthSocialGithubGuard;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthSocialGithubGuard,
                { provide: AuthService, useValue: authService },
                {
                    provide: RequestStoreService,
                    useValue: requestStoreService,
                },
            ],
        }).compile();

        guard = module.get(AuthSocialGithubGuard);
    });

    describe('canActivate', () => {
        it.each([
            ['the body is missing', undefined],
            ['code is missing', { ...body, code: undefined }],
            ['redirectUri is missing', { ...body, redirectUri: undefined }],
            ['codeVerifier is missing', { ...body, codeVerifier: undefined }],
            ['the verifier is malformed', { ...body, codeVerifier: 'short' }],
        ])(
            'throws AuthSocialGithubRequiredException when %s',
            async (_label, requestBody) => {
                const request: MockProxy<IRequestApp> = mock<IRequestApp>();
                request.body = requestBody;

                const rejection = guard.canActivate(
                    buildHttpExecutionContext(request)
                );

                await expect(rejection).rejects.toMatchObject({
                    module: 'auth',
                    statusCode: EnumAuthStatusCodeError.socialGithubRequired,
                });
                expect(authService.validateOauthGithub).not.toHaveBeenCalled();
                expect(requestStoreService.set).not.toHaveBeenCalled();
            }
        );

        it('validates the code and stores the social context', async () => {
            const request: MockProxy<IRequestApp> = mock<IRequestApp>();
            request.body = { ...body, username: 'jane', from: 'website' };
            const authContext: IAuthSocialContext = {
                email: 'jane@example.com',
                emailVerified: true,
                subject: '583231',
            };
            authService.validateOauthGithub.mockResolvedValue(authContext);

            const result = await guard.canActivate(
                buildHttpExecutionContext(request)
            );

            expect(result).toBe(true);
            expect(requestStoreService.set).toHaveBeenCalledWith(
                AuthSocialContextStoreKey,
                authContext
            );
            expect(authService.validateOauthGithub).toHaveBeenCalledWith(
                body.code,
                body.redirectUri,
                body.codeVerifier
            );
        });
    });
});
