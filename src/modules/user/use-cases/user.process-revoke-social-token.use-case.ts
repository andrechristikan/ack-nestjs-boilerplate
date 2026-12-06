import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { MessageService } from '@common/message/services/message.service';
import { QueueUnrecoverableException } from '@common/queue/exceptions/queue.unrecoverable.exception';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import { AuthSocialGithubNotConfiguredException } from '@modules/auth/exceptions/auth.social-github-not-configured.exception';
import { AuthSocialGoogleNotConfiguredException } from '@modules/auth/exceptions/auth.social-google-not-configured.exception';
import { AuthSocialService } from '@modules/auth/services/auth.social.service';
import type { IUserRevokeSocialTokenEncryptedPayload } from '@modules/user/interfaces/user.interface';
import { UserSocialService } from '@modules/user/services/user.social.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserProcessRevokeSocialTokenUseCase implements IAppUseCase<
    [IUserRevokeSocialTokenEncryptedPayload],
    IQueueResponse
> {
    constructor(
        private readonly userSocialService: UserSocialService,
        private readonly authSocialService: AuthSocialService,
        private readonly messageService: MessageService
    ) {}

    async execute({
        userId,
        provider,
        tokenClientId,
        encryptedToken,
    }: IUserRevokeSocialTokenEncryptedPayload): Promise<IQueueResponse> {
        const token = this.userSocialService.decryptToken(
            userId,
            encryptedToken
        );

        try {
            await this.authSocialService.revoke(provider, tokenClientId, token);
        } catch (error: unknown) {
            if (
                error instanceof AuthSocialGoogleNotConfiguredException ||
                error instanceof AuthSocialGithubNotConfiguredException
            ) {
                const failure = this.messageService.setMessage(
                    'user.queue.error.revokeSocialTokenNotConfigured',
                    { properties: { provider } }
                );

                throw new QueueUnrecoverableException(failure, true, error);
            }

            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(error);
        }

        const message = this.messageService.setMessage(
            'user.queue.revokeSocialToken'
        );

        return { message };
    }
}
