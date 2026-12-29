import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import type { IPaginationQueryCursorParams } from '@common/pagination/interfaces/pagination.interface';
import { PaginationService } from '@common/pagination/services/pagination.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { NotificationUserSettingConfigurableWhere } from '@modules/notification/constants/notification.constant';
import type { INotificationUserSettingUpdate } from '@modules/notification/interfaces/notification.interface';
import type { INotificationUserSettingRepository } from '@modules/notification/interfaces/notification.user-setting-repository.interface';
import { Injectable } from '@nestjs/common';
import {
    EnumNotificationChannel,
    EnumNotificationType,
} from '@generated/prisma-client/client';
import type { NotificationUserSetting } from '@generated/prisma-client/client';

@Injectable()
export class NotificationUserSettingRepository implements INotificationUserSettingRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly paginationService: PaginationService
    ) {}

    async findUserSetting(userId: string): Promise<NotificationUserSetting[]> {
        return this.databaseService.client.notificationUserSetting.findMany({
            where: { userId },
        });
    }

    async findConfigurableWithPaginationCursor(
        userId: string,
        { where, ...params }: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<NotificationUserSetting>> {
        return this.paginationService.cursor(
            this.databaseService.client.notificationUserSetting,
            {
                ...params,
                where: {
                    ...where,
                    ...NotificationUserSettingConfigurableWhere,
                    userId,
                },
            }
        );
    }

    async createDefaultsManyInTx(
        tx: IDatabaseTransactionClient,
        userIds: string[],
        createdBy: string
    ): Promise<void> {
        await tx.notificationUserSetting.createMany({
            data: userIds.flatMap(userId =>
                Object.values(EnumNotificationChannel).flatMap(channel =>
                    Object.values(EnumNotificationType).map(type => ({
                        userId,
                        channel,
                        type,
                        isActive: true,
                        createdBy,
                    }))
                )
            ),
        });
    }

    async updateUserSettingInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { channel, type, isActive }: INotificationUserSettingUpdate
    ): Promise<boolean> {
        const { count } = await tx.notificationUserSetting.updateMany({
            where: { userId, channel, type },
            data: {
                isActive,
            },
        });

        return count > 0;
    }
}
