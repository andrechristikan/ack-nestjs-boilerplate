import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type {
    EnumUserSocialProvider,
    UserSocial,
} from '@generated/prisma-client/client';
import type { IPaginationQueryCursorParams } from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type {
    IUserSocialCreate,
    IUserSocialList,
    IUserSocialToken,
} from '@modules/user/interfaces/user.interface';

export interface IUserSocialRepository {
    findOneByProviderAndSubject(
        provider: EnumUserSocialProvider,
        subject: string
    ): Promise<UserSocial | null>;
    findOneByUserAndProvider(
        userId: string,
        provider: EnumUserSocialProvider
    ): Promise<UserSocial | null>;
    findWithPaginationCursor(
        userId: string,
        pagination: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<IUserSocialList>>;
    createInTx(
        tx: IDatabaseTransactionClient,
        data: IUserSocialCreate
    ): Promise<void>;
    updateTokenInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        provider: EnumUserSocialProvider,
        encryptedToken: string,
        tokenClientId: string,
        updatedBy: string
    ): Promise<void>;
    findManyTokenByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<IUserSocialToken[]>;
    deleteByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<number>;
}
