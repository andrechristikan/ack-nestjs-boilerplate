import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { MessageService } from '@common/message/services/message.service';
import { QueueUnrecoverableException } from '@common/queue/exceptions/queue.unrecoverable.exception';
import { EnumUserSocialProvider } from '@generated/prisma-client/client';
import { AuthProviderUnavailableException } from '@modules/auth/exceptions/auth.provider-unavailable.exception';
import { AuthSocialGithubNotConfiguredException } from '@modules/auth/exceptions/auth.social-github-not-configured.exception';
import { AuthSocialGoogleNotConfiguredException } from '@modules/auth/exceptions/auth.social-google-not-configured.exception';
import { AuthSocialService } from '@modules/auth/services/auth.social.service';
import type { IUserRevokeSocialTokenEncryptedPayload } from '@modules/user/interfaces/user.interface';
import { UserSocialService } from '@modules/user/services/user.social.service';
import { UserProcessRevokeSocialTokenUseCase } from '@modules/user/use-cases/user.process-revoke-social-token.use-case';

describe('UserProcessRevokeSocialTokenUseCase', () => {
    const messageService: MockProxy<MessageService> = mock<MessageService>();
    const userSocialService: MockProxy<UserSocialService> =
        mock<UserSocialService>();
    const authSocialService: MockProxy<AuthSocialService> =
        mock<AuthSocialService>();

    let useCase: UserProcessRevokeSocialTokenUseCase;

    const payload: IUserRevokeSocialTokenEncryptedPayload = {
        userId: 'user-bramble',
        provider: EnumUserSocialProvider.socialGithub,
        tokenClientId: 'client-bramble',
        encryptedToken: 'sealed-bramble',
    };

    beforeEach(async () => {
        messageService.setMessage.mockImplementation((path: string) => path);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserProcessRevokeSocialTokenUseCase,
                { provide: MessageService, useValue: messageService },
                { provide: UserSocialService, useValue: userSocialService },
                { provide: AuthSocialService, useValue: authSocialService },
            ],
        }).compile();

        useCase = module.get(UserProcessRevokeSocialTokenUseCase);
    });

    describe('execute', () => {
        it('decrypts the token with the payload user id, revokes the grant at the provider, and returns the message', async () => {
            userSocialService.decryptToken.mockReturnValue('token-bramble');
            authSocialService.revoke.mockResolvedValue();

            const result = await useCase.execute(payload);

            expect(userSocialService.decryptToken).toHaveBeenCalledWith(
                'user-bramble',
                'sealed-bramble'
            );
            expect(authSocialService.revoke).toHaveBeenCalledWith(
                EnumUserSocialProvider.socialGithub,
                'client-bramble',
                'token-bramble'
            );
            expect(result).toEqual({ message: 'user.queue.revokeSocialToken' });
        });

        it.each([
            [
                EnumUserSocialProvider.socialGoogle,
                new AuthSocialGoogleNotConfiguredException(),
            ],
            [
                EnumUserSocialProvider.socialGithub,
                new AuthSocialGithubNotConfiguredException(),
            ],
        ] as const)(
            'throws a fatal unrecoverable exception carrying the cause when the %s provider is not configured',
            async (provider, cause) => {
                userSocialService.decryptToken.mockReturnValue('token-bramble');
                authSocialService.revoke.mockRejectedValue(cause);

                const rejection = useCase.execute({ ...payload, provider });

                await expect(rejection).rejects.toBeInstanceOf(
                    QueueUnrecoverableException
                );
                await expect(rejection).rejects.toMatchObject({
                    message: 'user.queue.error.revokeSocialTokenNotConfigured',
                    isFatal: true,
                    rawError: cause,
                });
                expect(messageService.setMessage).toHaveBeenCalledWith(
                    'user.queue.error.revokeSocialTokenNotConfigured',
                    { properties: { provider } }
                );
            }
        );

        it('rethrows a provider outage unchanged so BullMQ retries the job', async () => {
            const outage = new AuthProviderUnavailableException();
            userSocialService.decryptToken.mockReturnValue('token-bramble');
            authSocialService.revoke.mockRejectedValue(outage);

            const rejection = useCase.execute(payload);

            await expect(rejection).rejects.toBe(outage);
        });

        it('wraps a foreign error once as an unknown exception carrying the cause', async () => {
            const failure = new Error('adapter crashed');
            userSocialService.decryptToken.mockReturnValue('token-bramble');
            authSocialService.revoke.mockRejectedValue(failure);

            const rejection = useCase.execute(payload);

            await expect(rejection).rejects.toBeInstanceOf(AppUnknownException);
            await expect(rejection).rejects.toMatchObject({
                rawError: failure,
            });
        });
    });
});
