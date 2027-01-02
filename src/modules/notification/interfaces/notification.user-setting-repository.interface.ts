import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type { IPaginationQueryCursorParams } from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { INotificationUserSettingUpdate } from '@modules/notification/interfaces/notification.interface';
import type { NotificationUserSetting } from '@generated/prisma-client/client';

export interface INotificationUserSettingRepository {
    findUserSetting(userId: string): Promise<NotificationUserSetting[]>;
    findConfigurableWithPaginationCursor(
        userId: string,
        { where, ...params }: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<NotificationUserSetting>>;
    createDefaultsManyInTx(
        tx: IDatabaseTransactionClient,
        userIds: string[],
        createdBy: string
    ): Promise<void>;
    updateUserSettingInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { channel, type, isActive }: INotificationUserSettingUpdate
    ): Promise<boolean>;
}
