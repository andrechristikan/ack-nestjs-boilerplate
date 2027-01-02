import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import type {
    EnumUserSocialProvider,
    UserSocial,
} from '@generated/prisma-client/client';
import type { IPaginationQueryCursorParams } from '@common/pagination/interfaces/pagination.interface';
import { PaginationService } from '@common/pagination/services/pagination.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    UserSocialListSelect,
    UserSocialTokenSelect,
} from '@modules/user/constants/user.constant';
import type {
    IUserSocialCreate,
    IUserSocialList,
    IUserSocialToken,
} from '@modules/user/interfaces/user.interface';
import type { IUserSocialRepository } from '@modules/user/interfaces/user.social-repository.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserSocialRepository implements IUserSocialRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly paginationService: PaginationService
    ) {}

    async findOneByProviderAndSubject(
        provider: EnumUserSocialProvider,
        subject: string
    ): Promise<UserSocial | null> {
        return this.databaseService.client.userSocial.findUnique({
            where: { provider_subject: { provider, subject } },
        });
    }

    async findOneByUserAndProvider(
        userId: string,
        provider: EnumUserSocialProvider
    ): Promise<UserSocial | null> {
        return this.databaseService.client.userSocial.findUnique({
            where: { userId_provider: { userId, provider } },
        });
    }

    async findWithPaginationCursor(
        userId: string,
        { where, ...others }: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<IUserSocialList>> {
        return this.paginationService.cursor(
            this.databaseService.client.userSocial,
            {
                ...others,
                where: { ...where, userId },
                select: UserSocialListSelect,
            }
        );
    }

    async createInTx(
        tx: IDatabaseTransactionClient,
        data: IUserSocialCreate
    ): Promise<void> {
        await tx.userSocial.create({ data });
    }

    async updateTokenInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        provider: EnumUserSocialProvider,
        encryptedToken: string,
        tokenClientId: string,
        updatedBy: string
    ): Promise<void> {
        await tx.userSocial.update({
            where: { userId_provider: { userId, provider } },
            data: { encryptedToken, tokenClientId, updatedBy },
        });
    }

    async findManyTokenByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<IUserSocialToken[]> {
        const rows = await tx.userSocial.findMany({
            where: {
                userId,
                encryptedToken: { not: null },
                tokenClientId: { not: null },
            },
            select: UserSocialTokenSelect,
        });

        return rows.map(({ provider, encryptedToken, tokenClientId }) => ({
            provider,
            encryptedToken: encryptedToken!,
            tokenClientId: tokenClientId!,
        }));
    }

    async deleteByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<number> {
        const { count } = await tx.userSocial.deleteMany({
            where: { userId },
        });

        return count;
    }
}
