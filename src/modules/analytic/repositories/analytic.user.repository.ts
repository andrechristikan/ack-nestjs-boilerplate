import { DatabaseService } from '@common/database/services/database.service';
import {
    EnumActivityLogAction,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import type {
    IAnalyticActiveUsersCount,
    IAnalyticBlockedUsers,
    IAnalyticChurnCount,
    IAnalyticCountBucket,
    IAnalyticVerifiedGroupCount,
} from '@modules/analytic/interfaces/analytic.interface';
import type { IAnalyticUserRepository } from '@modules/analytic/interfaces/analytic.user-repository.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticUserRepository implements IAnalyticUserRepository {
    constructor(private readonly databaseService: DatabaseService) {}

    private async countActiveSince(since: Date): Promise<number> {
        return this.databaseService.client.user.count({
            where: { deletedAt: null, lastLoginAt: { gte: since } },
        });
    }

    async countRegistrations(startDate: Date, endDate: Date): Promise<number> {
        return this.databaseService.client.user.count({
            where: {
                deletedAt: null,
                signUpAt: { gte: startDate, lt: endDate },
            },
        });
    }

    async findChurnCounts(
        startDate: Date,
        endDate: Date
    ): Promise<IAnalyticChurnCount> {
        const [deleted, total] = await Promise.all([
            this.databaseService.client.user.count({
                where: { deletedAt: { gte: startDate, lt: endDate } },
            }),
            this.databaseService.client.user.count({
                where: {
                    signUpAt: { lt: startDate },
                    OR: [
                        { deletedAt: null },
                        { deletedAt: { gte: startDate } },
                    ],
                },
            }),
        ]);

        return { deleted, total };
    }

    async findBlockedCounts(
        startDate: Date,
        endDate: Date
    ): Promise<IAnalyticBlockedUsers> {
        const [trend, current] = await Promise.all([
            this.databaseService.client.activityLog.count({
                where: {
                    action: EnumActivityLogAction.userBlockedByAdmin,
                    createdAt: { gte: startDate, lt: endDate },
                },
            }),
            this.databaseService.client.user.count({
                where: { status: EnumUserStatus.blocked, deletedAt: null },
            }),
        ]);

        return { trend, current };
    }

    async findActiveCounts(
        dailySince: Date,
        weeklySince: Date,
        monthlySince: Date
    ): Promise<IAnalyticActiveUsersCount> {
        const [daily, weekly, monthly] = await Promise.all([
            this.countActiveSince(dailySince),
            this.countActiveSince(weeklySince),
            this.countActiveSince(monthlySince),
        ]);

        return { daily, weekly, monthly };
    }

    async groupSignUpWith(
        startDate: Date | null,
        endDate: Date | null
    ): Promise<IAnalyticCountBucket[]> {
        const rows = await this.databaseService.client.user.groupBy({
            by: ['signUpWith'],
            where: {
                deletedAt: null,
                ...(startDate &&
                    endDate && { signUpAt: { gte: startDate, lt: endDate } }),
            },
            _count: { _all: true },
        });

        return rows.map(row => ({
            key: row.signUpWith,
            count: row._count._all,
        }));
    }

    async groupEmailVerification(
        startDate: Date | null,
        endDate: Date | null
    ): Promise<IAnalyticVerifiedGroupCount[]> {
        const rows = await this.databaseService.client.user.groupBy({
            by: ['isVerified'],
            where: {
                deletedAt: null,
                ...(startDate &&
                    endDate && { signUpAt: { gte: startDate, lt: endDate } }),
            },
            _count: { _all: true },
        });

        return rows.map(row => ({
            isVerified: row.isVerified,
            count: row._count._all,
        }));
    }

    async groupStatus(): Promise<IAnalyticCountBucket[]> {
        const rows = await this.databaseService.client.user.groupBy({
            by: ['status'],
            where: { deletedAt: null },
            _count: { _all: true },
        });

        return rows.map(row => ({ key: row.status, count: row._count._all }));
    }

    async groupCountry(): Promise<IAnalyticCountBucket[]> {
        const rows = await this.databaseService.client.user.groupBy({
            by: ['countryId'],
            where: { deletedAt: null },
            _count: { _all: true },
        });

        return rows.map(row => ({
            key: row.countryId,
            count: row._count._all,
        }));
    }

    async groupRole(): Promise<IAnalyticCountBucket[]> {
        const rows = await this.databaseService.client.user.groupBy({
            by: ['roleId'],
            where: { deletedAt: null },
            _count: { _all: true },
        });

        return rows.map(row => ({ key: row.roleId, count: row._count._all }));
    }
}
