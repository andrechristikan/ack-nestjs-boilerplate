import { DatabaseService } from '@common/database/services/database.service';
import { EnumPaginationOrderDirectionType } from '@common/pagination/enums/pagination.enum';
import type { IAnalyticNotificationDelivery } from '@modules/analytic/interfaces/analytic.interface';
import type { IAnalyticNotificationRepository } from '@modules/analytic/interfaces/analytic.notification-repository.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticNotificationRepository implements IAnalyticNotificationRepository {
    constructor(private readonly databaseService: DatabaseService) {}

    async groupDelivery(
        startDate: Date,
        endDate: Date
    ): Promise<IAnalyticNotificationDelivery[]> {
        const createdAt = { gte: startDate, lt: endDate };
        const [rows, unsentRows] = await Promise.all([
            this.databaseService.client.notificationDelivery.groupBy({
                by: ['channel'],
                where: { createdAt },
                _count: { _all: true, sentAt: true },
                orderBy: { channel: EnumPaginationOrderDirectionType.asc },
            }),
            this.databaseService.client.notificationDelivery.groupBy({
                by: ['channel'],
                where: { createdAt, sentAt: null },
                _count: { _all: true, processedAt: true },
            }),
        ]);
        const unsentByChannel = new Map(
            unsentRows.map(row => [row.channel, row._count])
        );

        return rows.map(({ channel, _count: count }) => {
            const unsent = unsentByChannel.get(channel);
            const failed = unsent?.processedAt ?? 0;

            return {
                channel,
                total: count._all,
                sent: count.sentAt,
                failed,
                pending: (unsent?._all ?? 0) - failed,
            };
        });
    }
}
