import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type {
    IPaginationEqual,
    IPaginationQueryCursorParams,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { EnumDeviceNotificationProvider } from '@generated/prisma-client/client';
import type {
    IDeviceOwnership,
    IDeviceOwnershipLoginUpsert,
    IDeviceOwnershipWithSession,
    IDeviceRefresh,
} from '@modules/device/interfaces/device.interface';

export interface IDeviceOwnershipRepository {
    upsertActiveInTx(
        tx: IDatabaseTransactionClient,
        deviceId: string,
        userId: string,
        notificationToken: string | null,
        notificationProvider: EnumDeviceNotificationProvider | null,
        now: Date
    ): Promise<IDeviceOwnershipLoginUpsert>;
    clearNotificationInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deviceOwnershipId: string,
        updatedBy: string,
        now: Date
    ): Promise<boolean>;
    existsUnrevokedById(
        userId: string,
        deviceOwnershipId: string
    ): Promise<boolean>;
    removeOwnershipInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deviceOwnershipId: string,
        removedBy: string,
        now: Date,
        idleSince: Date
    ): Promise<IDeviceOwnership>;
    revokeAllByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        revokedBy: string,
        now: Date
    ): Promise<void>;
    findWithPaginationOffsetByAdmin(
        userId: string,
        { where, ...others }: IPaginationQueryOffsetParams,
        isRevoked: Record<string, IPaginationEqual> | null,
        idleSince: Date
    ): Promise<IResponsePaginationReturn<IDeviceOwnership>>;
    findActiveWithPaginationCursor(
        userId: string,
        sessionId: string,
        { where, ...others }: IPaginationQueryCursorParams,
        idleSince: Date
    ): Promise<IResponsePaginationReturn<IDeviceOwnershipWithSession>>;
    findTokensByUserId(
        userId: string,
        now: Date,
        idleSince: Date
    ): Promise<string[]>;
    refreshInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deviceOwnershipId: string,
        { notificationToken }: IDeviceRefresh,
        notificationProvider: EnumDeviceNotificationProvider | null,
        now: Date
    ): Promise<string>;
    touchInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deviceOwnershipId: string,
        now: Date
    ): Promise<string>;
    clearTokenFromOtherUsersInTx(
        tx: IDatabaseTransactionClient,
        notificationToken: string,
        userId: string
    ): Promise<void>;
    findOtherIdsByDeviceInTx(
        tx: IDatabaseTransactionClient,
        deviceId: string,
        userId: string
    ): Promise<string[]>;
    clearTokensInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        tokens: string[]
    ): Promise<void>;
    clearStaleTokens(thresholdInMs: number): Promise<number>;
}
