import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { DatabaseService } from '@common/database/services/database.service';
import type { IPaginationQueryOffsetParams } from '@common/pagination/interfaces/pagination.interface';
import { PaginationService } from '@common/pagination/services/pagination.service';
import { PaginationOffsetUtil } from '@common/pagination/utils/pagination.offset.util';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { Prisma } from '@generated/prisma-client/client';
import { AnalyticDeviceProliferationQuerySchema } from '@modules/analytic/dtos/analytic.device-proliferation-query.dto';
import { AnalyticImpossibleTravelQuerySchema } from '@modules/analytic/dtos/analytic.impossible-travel-query.dto';
import { AnalyticLoginSpikeIpCountQuerySchema } from '@modules/analytic/dtos/analytic.login-spike-ip-count-query.dto';
import { AnalyticLoginSpikeIpQuerySchema } from '@modules/analytic/dtos/analytic.login-spike-ip-query.dto';
import { EnumAnalyticGroupKey } from '@modules/analytic/enums/analytic.enum';
import type { IAnalyticAnomalyRepository } from '@modules/analytic/interfaces/analytic.anomaly-repository.interface';
import type {
    IAnalyticDateRange,
    IAnalyticDeviceProliferationResult,
    IAnalyticImpossibleTravel,
    IAnalyticImpossibleTravelThresholds,
    IAnalyticLoginSpikeIp,
    IAnalyticNearLockout,
    IAnalyticSnapshotItemInput,
} from '@modules/analytic/interfaces/analytic.interface';
import { AnalyticSqlUtil } from '@modules/analytic/utils/analytic.sql.util';
import {
    UserAdminNearLockoutSelect,
    UserLoginAnalyticActions,
} from '@modules/user/constants/user.constant';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticAnomalyRepository implements IAnalyticAnomalyRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly paginationService: PaginationService,
        private readonly paginationOffsetUtil: PaginationOffsetUtil,
        private readonly analyticSqlUtil: AnalyticSqlUtil
    ) {}

    private loginSpikeIp(
        range: IAnalyticDateRange,
        minUniqueAccounts: number
    ): Prisma.Sql {
        const start = this.analyticSqlUtil.toDate(range.startDate);
        const end = this.analyticSqlUtil.toDate(range.endDate);

        return Prisma.sql`
            SELECT
                coalesce(host("ipAddress"), ${EnumAnalyticGroupKey.unknown}) AS "ipAddress",
                count(DISTINCT "userId")::int AS "uniqueUsers",
                count(*)::int AS attempts
            FROM activity_logs
            WHERE action = ANY(${UserLoginAnalyticActions}::"EnumActivityLogAction"[])
                AND "createdAt" >= ${start} AND "createdAt" < ${end}
            GROUP BY 1
            HAVING count(DISTINCT "userId") >= ${minUniqueAccounts}`;
    }

    async findImpossibleTravel(
        range: IAnalyticDateRange,
        thresholds: IAnalyticImpossibleTravelThresholds
    ): Promise<IAnalyticSnapshotItemInput<IAnalyticImpossibleTravel>[]> {
        const query = this.analyticSqlUtil.impossibleTravel(range, thresholds);
        const rows = await this.databaseService.client.$queryRaw(query);
        const parsed = AnalyticImpossibleTravelQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return parsed.data.map(row => ({
            key: row.userId,
            value: row.distanceKm,
            occurredAt: row.occurredAt,
            data: {
                userId: row.userId,
                fromSessionId: row.fromSessionId,
                toSessionId: row.toSessionId,
                distanceKm: row.distanceKm,
                deltaMs: row.deltaMs,
            },
        }));
    }

    async findDeviceProliferation(
        zScoreThreshold: number
    ): Promise<IAnalyticDeviceProliferationResult> {
        const rows = await this.databaseService.client.$queryRaw`
            WITH per_user AS (
                SELECT "userId", count(*)::int AS "deviceCount"
                FROM device_ownerships
                WHERE NOT "isRevoked"
                GROUP BY "userId"
            ), stats AS (
                SELECT
                    coalesce(avg("deviceCount"), 0)::float8 AS avg,
                    coalesce(stddev_pop("deviceCount"), 0)::float8 AS "stdDev"
                FROM per_user
            ), scored AS (
                SELECT "userId", "deviceCount", ("deviceCount" - avg) / nullif("stdDev", 0) AS "zScore"
                FROM per_user CROSS JOIN stats
            )
            SELECT stats.avg, stats."stdDev", scored.*
            FROM stats
            LEFT JOIN scored ON scored."zScore" > ${zScoreThreshold}::float8
            ORDER BY scored."deviceCount" DESC, scored."userId"`;
        const parsed = AnalyticDeviceProliferationQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        const [first] = parsed.data;

        return {
            avg: first?.avg ?? 0,
            stdDev: first?.stdDev ?? 0,
            rows: parsed.data.flatMap(row =>
                row.userId === null
                    ? []
                    : [
                          {
                              userId: row.userId,
                              deviceCount: row.deviceCount,
                              zScore: row.zScore,
                          },
                      ]
            ),
        };
    }

    async countLoginSpikeIp(
        range: IAnalyticDateRange,
        minUniqueAccounts: number
    ): Promise<number> {
        const source = this.loginSpikeIp(range, minUniqueAccounts);
        const rows = await this.databaseService.client
            .$queryRaw`SELECT count(*)::int AS n FROM (${source}) g`;
        const parsed = AnalyticLoginSpikeIpCountQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return parsed.data[0]?.n ?? 0;
    }

    async findLoginSpikeIpOffset(
        range: IAnalyticDateRange,
        minUniqueAccounts: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticLoginSpikeIp>> {
        const source = this.loginSpikeIp(range, minUniqueAccounts);
        const query = this.analyticSqlUtil.page(source, params, 'ipAddress');
        const [rows, total] = await Promise.all([
            this.databaseService.client.$queryRaw(query),
            this.countLoginSpikeIp(range, minUniqueAccounts),
        ]);
        const parsed = AnalyticLoginSpikeIpQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return this.paginationOffsetUtil.page(parsed.data, total, params);
    }

    async countNearLockout(minAttempt: number, now: Date): Promise<number> {
        return this.databaseService.client.user.count({
            where: {
                deletedAt: null,
                OR: [
                    { passwordAttempt: { gte: minAttempt } },
                    { passwordLockedUntil: { gt: now } },
                ],
            },
        });
    }

    async findNearLockoutOffset(
        minAttempt: number,
        now: Date,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticNearLockout>> {
        const { where, ...rest } = params;

        return this.paginationService.offset(this.databaseService.client.user, {
            ...rest,
            where: {
                AND: [
                    ...(where ? [where] : []),
                    { deletedAt: null },
                    {
                        OR: [
                            { passwordAttempt: { gte: minAttempt } },
                            { passwordLockedUntil: { gt: now } },
                        ],
                    },
                ],
            },
            select: UserAdminNearLockoutSelect,
        });
    }
}
