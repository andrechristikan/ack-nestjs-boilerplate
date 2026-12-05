import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { IPaginationQueryCursorParams } from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { EnumUserSocialProvider } from '@generated/prisma-client/client';
import { UserSocialTokenEncryptionPurpose } from '@modules/user/constants/user.constant';
import { UserSocialLoginContract } from '@modules/user/contracts/user.social-login.contract';
import type { IUserSocialList } from '@modules/user/interfaces/user.interface';
import { UserQueue } from '@modules/user/queues/user.queue';
import { UserSocialRepository } from '@modules/user/repositories/user.social.repository';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UserSocialService {
    private readonly encryptionSecret: string;

    constructor(
        private readonly userSocialRepository: UserSocialRepository,
        private readonly userQueue: UserQueue,
        private readonly outboxService: OutboxService,
        private readonly helperEncryptionService: HelperEncryptionService,
        private readonly configService: ConfigService
    ) {
        this.encryptionSecret = this.configService.get<string>(
            'app.encryptionSecret'
        )!;
    }

    private encryptToken(token: string, userId: string): string {
        return this.helperEncryptionService.aes256Encrypt(
            token,
            this.encryptionSecret,
            UserSocialTokenEncryptionPurpose,
            userId
        );
    }

    async getListCursor(
        userId: string,
        pagination: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<IUserSocialList>> {
        return this.userSocialRepository.findWithPaginationCursor(
            userId,
            pagination
        );
    }

    /** Returns the id of the user linked to the subject, or null when no link holds it. */
    async getUserIdBySubject(
        provider: EnumUserSocialProvider,
        subject: string
    ): Promise<string | null> {
        const social =
            await this.userSocialRepository.findOneByProviderAndSubject(
                provider,
                subject
            );

        return social?.userId ?? null;
    }

    /** Throws the provider's invalid exception when the user holds any link for it; call it only after the token's subject matched no link. */
    async assertLinkable(
        userId: string,
        provider: EnumUserSocialProvider
    ): Promise<void> {
        const social = await this.userSocialRepository.findOneByUserAndProvider(
            userId,
            provider
        );
        if (social === null) {
            return;
        }

        throw new UserSocialLoginContract[provider].invalidException(
            'Provider subject does not match the linked account'
        );
    }

    /** Stores the token sealed with the user id, and both token columns null when the provider returned none. */
    async linkInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        provider: EnumUserSocialProvider,
        subject: string,
        providerToken: string | null,
        tokenClientId: string,
        createdBy: string
    ): Promise<void> {
        let encryptedToken: string | null = null;
        let storedClientId: string | null = null;
        if (providerToken !== null) {
            encryptedToken = this.encryptToken(providerToken, userId);
            storedClientId = tokenClientId;
        }

        await this.userSocialRepository.createInTx(tx, {
            userId,
            provider,
            subject,
            encryptedToken,
            tokenClientId: storedClientId,
            createdBy,
        });
    }

    /** Overwrites the stored token and client id; writes nothing when the provider returned no token. */
    async updateTokenInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        provider: EnumUserSocialProvider,
        providerToken: string | null,
        tokenClientId: string
    ): Promise<void> {
        if (providerToken === null) {
            return;
        }

        const encryptedToken = this.encryptToken(providerToken, userId);

        await this.userSocialRepository.updateTokenInTx(
            tx,
            userId,
            provider,
            encryptedToken,
            tokenClientId,
            userId
        );
    }

    decryptToken(userId: string, encryptedToken: string): string {
        return this.helperEncryptionService.aes256Decrypt(
            encryptedToken,
            this.encryptionSecret,
            UserSocialTokenEncryptionPurpose,
            userId
        );
    }

    /** Deletes every link of the user and adds one provider token revoke effect per link holding a token; returns the deleted count. */
    async removeByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<number> {
        const tokens = await this.userSocialRepository.findManyTokenByUserInTx(
            tx,
            userId
        );
        const deleting = this.userSocialRepository.deleteByUserInTx(tx, userId);

        if (tokens.length === 0) {
            return deleting;
        }

        const effects = tokens.map(
            ({ provider, tokenClientId, encryptedToken }) =>
                this.userQueue.revokeSocialTokenEffect(
                    userId,
                    provider,
                    tokenClientId,
                    encryptedToken
                )
        );
        const [count] = await Promise.all([
            deleting,
            this.outboxService.addManyInTx(tx, effects),
        ]);

        return count;
    }
}
