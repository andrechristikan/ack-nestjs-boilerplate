import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { DatabaseService } from '@common/database/services/database.service';
import { AnalyticCountRanges } from '@modules/analytic/constants/analytic.constant';
import { AnalyticDevicePerUserQuerySchema } from '@modules/analytic/dtos/analytic.device-per-user-query.dto';
import type { IAnalyticDeviceRepository } from '@modules/analytic/interfaces/analytic.device-repository.interface';
import type {
    IAnalyticCountBucket,
    IAnalyticDevicePushTokenCount,
} from '@modules/analytic/interfaces/analytic.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticDeviceRepository implements IAnalyticDeviceRepository {
    constructor(private readonly databaseService: DatabaseService) {}

    async groupPlatform(): Promise<IAnalyticCountBucket[]> {
        const rows = await this.databaseService.client.device.groupBy({
            by: ['platform'],
            _count: { _all: true },
        });

        return rows.map(row => ({ key: row.platform, count: row._count._all }));
    }

    async countPushToken(): Promise<IAnalyticDevicePushTokenCount> {
        const result =
            await this.databaseService.client.deviceOwnership.aggregate({
                where: { isRevoked: false },
                _count: { _all: true, notificationToken: true },
            });

        return {
            total: result._count._all,
            withToken: result._count.notificationToken,
        };
    }

    async groupPerUser(): Promise<IAnalyticCountBucket[]> {
        const rangeMins = AnalyticCountRanges.map(range => range.min);
        const rows = await this.databaseService.client.$queryRaw`
            SELECT width_bucket(devices, ${rangeMins}::int[]) AS bucket, count(*)::int AS count
            FROM (
                SELECT count(*)::int AS devices
                FROM device_ownerships
                WHERE NOT "isRevoked"
                GROUP BY "userId"
            ) per_user
            GROUP BY 1`;
        const parsed = AnalyticDevicePerUserQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        const countByBucket = new Map(
            parsed.data.map(row => [row.bucket, row.count])
        );

        return AnalyticCountRanges.map((range, index) => ({
            key: range.key,
            count: countByBucket.get(index + 1) ?? 0,
        }));
    }

    async countInactive(before: Date): Promise<number> {
        return this.databaseService.client.deviceOwnership.count({
            where: { isRevoked: false, lastActiveAt: { lt: before } },
        });
    }
}
