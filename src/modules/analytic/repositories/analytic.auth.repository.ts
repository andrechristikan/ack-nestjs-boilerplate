import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { DatabaseService } from '@common/database/services/database.service';
import {
    EnumActivityLogAction,
    EnumPasswordHistoryType,
    EnumVerificationType,
    Prisma,
} from '@generated/prisma-client/client';
import type { IActivityLogAnalyticActionCount } from '@modules/activity-log/interfaces/activity-log.interface';
import { AnalyticCountRanges } from '@modules/analytic/constants/analytic.constant';
import { AnalyticAuthConcurrentSessionsQuerySchema } from '@modules/analytic/dtos/analytic.auth-concurrent-sessions-query.dto';
import { AnalyticAuthSessionsGroupQuerySchema } from '@modules/analytic/dtos/analytic.auth-sessions-group-query.dto';
import type { IAnalyticAuthRepository } from '@modules/analytic/interfaces/analytic.auth-repository.interface';
import type {
    IAnalyticCountBucket,
    IAnalyticGroupCount,
    IAnalyticMfaAdoptionCount,
    IAnalyticUsedGroupCount,
    IAnalyticVerificationGroupCount,
} from '@modules/analytic/interfaces/analytic.interface';
import { AnalyticSqlUtil } from '@modules/analytic/utils/analytic.sql.util';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticAuthRepository implements IAnalyticAuthRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly analyticSqlUtil: AnalyticSqlUtil
    ) {}

    private activeSessionFilter(now: Date, idleSince: Date): Prisma.Sql {
        const nowDate = this.analyticSqlUtil.toDate(now);
        const idleSinceDate = this.analyticSqlUtil.toDate(idleSince);

        return Prisma.sql`NOT "isRevoked" AND "expiredAt" > ${nowDate} AND "lastActiveAt" >= ${idleSinceDate}`;
    }

    private async groupActiveSessions(
        key: Prisma.Sql,
        startDate: Date,
        endDate: Date,
        now: Date,
        idleSince: Date
    ): Promise<IAnalyticGroupCount[]> {
        const start = this.analyticSqlUtil.toDate(startDate);
        const end = this.analyticSqlUtil.toDate(endDate);
        const active = this.activeSessionFilter(now, idleSince);
        const rows = await this.databaseService.client.$queryRaw`
            SELECT ${key} AS key, count(*)::int AS count
            FROM sessions
            WHERE ${active} AND "createdAt" >= ${start} AND "createdAt" < ${end}
            GROUP BY 1`;
        const parsed = AnalyticAuthSessionsGroupQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return parsed.data;
    }

    async countActivityByActions(
        actions: EnumActivityLogAction[],
        startDate: Date,
        endDate: Date
    ): Promise<number> {
        return this.databaseService.client.activityLog.count({
            where: {
                action: { in: actions },
                createdAt: { gte: startDate, lt: endDate },
            },
        });
    }

    async groupActivityByAction(
        actions: EnumActivityLogAction[],
        startDate: Date | null,
        endDate: Date | null
    ): Promise<IActivityLogAnalyticActionCount[]> {
        const rows = await this.databaseService.client.activityLog.groupBy({
            by: ['action'],
            where: {
                action: { in: actions },
                ...(startDate &&
                    endDate && {
                        createdAt: { gte: startDate, lt: endDate },
                    }),
            },
            _count: { _all: true },
        });

        return rows.map(row => ({
            action: row.action,
            count: row._count._all,
        }));
    }

    async findConcurrentSessions(
        now: Date,
        idleSince: Date
    ): Promise<IAnalyticCountBucket[]> {
        const rangeMins = AnalyticCountRanges.map(range => range.min);
        const active = this.activeSessionFilter(now, idleSince);
        const rows = await this.databaseService.client.$queryRaw`
            SELECT width_bucket(sessions, ${rangeMins}::int[]) AS bucket, count(*)::int AS count
            FROM (
                SELECT count(*)::int AS sessions
                FROM sessions
                WHERE ${active}
                GROUP BY "userId"
            ) per_user
            GROUP BY 1`;
        const parsed =
            AnalyticAuthConcurrentSessionsQuerySchema.safeParse(rows);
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

    async groupSessionsGeo(
        startDate: Date,
        endDate: Date,
        now: Date,
        idleSince: Date
    ): Promise<IAnalyticGroupCount[]> {
        return this.groupActiveSessions(
            Prisma.sql`"geoLocation"->>'country'`,
            startDate,
            endDate,
            now,
            idleSince
        );
    }

    async groupSessionsUserAgent(
        startDate: Date,
        endDate: Date,
        now: Date,
        idleSince: Date
    ): Promise<IAnalyticGroupCount[]> {
        return this.groupActiveSessions(
            Prisma.sql`coalesce("userAgent"->'browser'->>'name', "userAgent"->'os'->>'name')`,
            startDate,
            endDate,
            now,
            idleSince
        );
    }

    async groupVerificationFunnel(
        startDate: Date,
        endDate: Date
    ): Promise<IAnalyticVerificationGroupCount[]> {
        const rows = await this.databaseService.client.verification.groupBy({
            by: ['type', 'isUsed'],
            where: {
                type: {
                    in: [
                        EnumVerificationType.email,
                        EnumVerificationType.mobileNumber,
                    ],
                },
                createdAt: { gte: startDate, lt: endDate },
            },
            _count: { _all: true },
        });

        return rows.map(row => ({
            type: row.type,
            isUsed: row.isUsed,
            count: row._count._all,
        }));
    }

    async countPasswordHistoryByType(
        type: EnumPasswordHistoryType,
        startDate: Date,
        endDate: Date
    ): Promise<number> {
        return this.databaseService.client.passwordHistory.count({
            where: {
                type,
                createdAt: { gte: startDate, lt: endDate },
            },
        });
    }

    async groupForgotPasswordConversion(
        startDate: Date,
        endDate: Date
    ): Promise<IAnalyticUsedGroupCount[]> {
        const rows = await this.databaseService.client.forgotPassword.groupBy({
            by: ['isUsed'],
            where: { createdAt: { gte: startDate, lt: endDate } },
            _count: { _all: true },
        });

        return rows.map(row => ({
            isUsed: row.isUsed,
            count: row._count._all,
        }));
    }

    async findMfaAdoption(): Promise<IAnalyticMfaAdoptionCount> {
        const [enabled, total] = await Promise.all([
            this.databaseService.client.user.count({
                where: {
                    deletedAt: null,
                    mfa: { isNot: null },
                    OR: [
                        { mfaTotp: { is: { secret: { not: null } } } },
                        { mfaPasskeys: { some: {} } },
                    ],
                },
            }),
            this.databaseService.client.user.count({
                where: { deletedAt: null },
            }),
        ]);

        return { enabled, total };
    }
}
