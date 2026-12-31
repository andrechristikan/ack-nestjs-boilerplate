import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { DatabaseService } from '@common/database/services/database.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import type { IPaginationQueryOffsetParams } from '@common/pagination/interfaces/pagination.interface';
import { PaginationOffsetUtil } from '@common/pagination/utils/pagination.offset.util';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    EnumActivityLogAction,
    EnumAnalyticSnapshotSignal,
    EnumPasswordHistoryType,
    Prisma,
} from '@generated/prisma-client/client';
import {
    AnalyticCredentialStuffingActions,
    AnalyticMassRegistrationActions,
} from '@modules/analytic/constants/analytic.constant';
import { AnalyticAccountTakeoverQuerySchema } from '@modules/analytic/dtos/analytic.account-takeover-query.dto';
import { AnalyticCredentialStuffingQuerySchema } from '@modules/analytic/dtos/analytic.credential-stuffing-query.dto';
import { AnalyticFraudCountQuerySchema } from '@modules/analytic/dtos/analytic.fraud-count-query.dto';
import { AnalyticRiskScoreQuerySchema } from '@modules/analytic/dtos/analytic.risk-score-query.dto';
import { AnalyticRiskScoreUserQuerySchema } from '@modules/analytic/dtos/analytic.risk-score-user-query.dto';
import { AnalyticSessionAfterAdminQuerySchema } from '@modules/analytic/dtos/analytic.session-after-admin-query.dto';
import { AnalyticSharedFingerprintQuerySchema } from '@modules/analytic/dtos/analytic.shared-fingerprint-query.dto';
import {
    EnumAnalyticFraudBand,
    EnumAnalyticFraudContributingSignal,
    EnumAnalyticGroupKey,
} from '@modules/analytic/enums/analytic.enum';
import type { IAnalyticFraudRepository } from '@modules/analytic/interfaces/analytic.fraud-repository.interface';
import type {
    IAnalyticAccountTakeover,
    IAnalyticCredentialStuffing,
    IAnalyticDateRange,
    IAnalyticForgotPasswordAbuse,
    IAnalyticFraudRiskScore,
    IAnalyticMassRegistration,
    IAnalyticPasswordResetEnumeration,
    IAnalyticRiskScoreOptions,
    IAnalyticSessionAfterAdmin,
    IAnalyticSharedFingerprint,
    IAnalyticSnapshotItem,
    IAnalyticSnapshotItemInput,
} from '@modules/analytic/interfaces/analytic.interface';
import { AnalyticSqlUtil } from '@modules/analytic/utils/analytic.sql.util';
import { UserLoginAnalyticActions } from '@modules/user/constants/user.constant';
import { Injectable } from '@nestjs/common';
import { Duration } from 'luxon';

@Injectable()
export class AnalyticFraudRepository implements IAnalyticFraudRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly paginationOffsetUtil: PaginationOffsetUtil,
        private readonly analyticSqlUtil: AnalyticSqlUtil,
        private readonly helperDateService: HelperDateService
    ) {}

    private windowBefore(now: Date, windowInMs: number): IAnalyticDateRange {
        const startDate = this.helperDateService.backward(
            now,
            Duration.fromMillis(windowInMs)
        );

        return { startDate, endDate: now };
    }

    private activityFilter(
        actions: EnumActivityLogAction[],
        range: IAnalyticDateRange
    ): Prisma.Sql {
        const start = this.analyticSqlUtil.toDate(range.startDate);
        const end = this.analyticSqlUtil.toDate(range.endDate);

        return Prisma.sql`action = ANY(${actions}::"EnumActivityLogAction"[]) AND "createdAt" >= ${start} AND "createdAt" < ${end}`;
    }

    private credentialStuffing(
        range: IAnalyticDateRange,
        minUniqueAccounts: number
    ): Prisma.Sql {
        const filter = this.activityFilter(
            AnalyticCredentialStuffingActions,
            range
        );

        return Prisma.sql`
            SELECT
                coalesce(host("ipAddress"), ${EnumAnalyticGroupKey.unknown}) AS "ipAddress",
                count(DISTINCT "userId")::int AS "uniqueUsers",
                count(*)::int AS "failCount"
            FROM activity_logs
            WHERE ${filter}
            GROUP BY 1
            HAVING count(DISTINCT "userId") >= ${minUniqueAccounts}`;
    }

    private accountTakeover(
        range: IAnalyticDateRange,
        newDeviceAfterPasswordChangeInMs: number
    ): Prisma.Sql {
        const start = this.analyticSqlUtil.toDate(range.startDate);
        const end = this.analyticSqlUtil.toDate(range.endDate);

        return Prisma.sql`
            SELECT changed.id, changed."userId", changed."createdAt" AS "passwordChangedAt"
            FROM password_histories changed
            WHERE changed.type = ${EnumPasswordHistoryType.profile}::"EnumPasswordHistoryType"
                AND changed."createdAt" >= ${start} AND changed."createdAt" < ${end}
                AND EXISTS (
                    SELECT 1 FROM device_ownerships owned
                    WHERE owned."userId" = changed."userId"
                        AND owned."createdAt" >= changed."createdAt"
                        AND owned."createdAt" < changed."createdAt" + make_interval(secs => ${newDeviceAfterPasswordChangeInMs}::float8 / 1000)
                )`;
    }

    private sessionAfterAdmin(
        range: IAnalyticDateRange,
        sessionAfterAdminRevokeInMs: number
    ): Prisma.Sql {
        const filter = this.activityFilter(
            [
                EnumActivityLogAction.userSessionRevokedByAdmin,
                EnumActivityLogAction.userAllSessionsRevokedByAdmin,
            ],
            range
        );

        return Prisma.sql`
            SELECT revoked.id, revoked."userId", revoked."createdAt" AS "revokedAt", login."createdAt" AS "loginAt"
            FROM (SELECT id, "userId", "createdAt" FROM activity_logs WHERE ${filter}) revoked
            CROSS JOIN LATERAL (
                SELECT "createdAt" FROM activity_logs
                WHERE "userId" = revoked."userId"
                    AND action = ANY(${UserLoginAnalyticActions}::"EnumActivityLogAction"[])
                    AND "createdAt" >= revoked."createdAt"
                    AND "createdAt" < revoked."createdAt" + make_interval(secs => ${sessionAfterAdminRevokeInMs}::float8 / 1000)
                ORDER BY "createdAt"
                LIMIT 1
            ) login`;
    }

    private nearLockoutUsers(minAttempt: number, now: Date): Prisma.Sql {
        const nowDate = this.analyticSqlUtil.toDate(now);

        return Prisma.sql`
            SELECT id AS "userId" FROM users
            WHERE "deletedAt" IS NULL AND ("passwordAttempt" >= ${minAttempt} OR "passwordLockedUntil" > ${nowDate})`;
    }

    private credentialStuffingUsers(
        range: IAnalyticDateRange,
        minUniqueAccounts: number
    ): Prisma.Sql {
        const filter = this.activityFilter(
            AnalyticCredentialStuffingActions,
            range
        );
        const flagged = this.credentialStuffing(range, minUniqueAccounts);

        return Prisma.sql`
            SELECT "userId" FROM activity_logs
            WHERE ${filter}
                AND coalesce(host("ipAddress"), ${EnumAnalyticGroupKey.unknown}) IN (SELECT "ipAddress" FROM (${flagged}) flagged)`;
    }

    private sharedFingerprintUsers(minUsersPerFingerprint: number): Prisma.Sql {
        return Prisma.sql`
            SELECT "userId" FROM device_ownerships
            WHERE NOT "isRevoked" AND "deviceId" IN (
                SELECT "deviceId" FROM device_ownerships
                WHERE NOT "isRevoked"
                GROUP BY "deviceId"
                HAVING count(*) >= ${minUsersPerFingerprint}
            )`;
    }

    private massRegistrationUsers(
        range: IAnalyticDateRange,
        minAccountsPerIp: number
    ): Prisma.Sql {
        const filter = this.activityFilter(
            AnalyticMassRegistrationActions,
            range
        );

        return Prisma.sql`
            SELECT "userId" FROM activity_logs
            WHERE ${filter} AND "ipAddress" IN (
                SELECT "ipAddress" FROM activity_logs
                WHERE ${filter} AND "ipAddress" IS NOT NULL
                GROUP BY "ipAddress"
                HAVING count(*) >= ${minAccountsPerIp}
            )`;
    }

    private forgotPasswordAbuseUsers(
        range: IAnalyticDateRange,
        minUnusedTokens: number
    ): Prisma.Sql {
        const start = this.analyticSqlUtil.toDate(range.startDate);
        const end = this.analyticSqlUtil.toDate(range.endDate);

        return Prisma.sql`
            SELECT "userId" FROM forgot_passwords
            WHERE NOT "isUsed" AND "createdAt" >= ${start} AND "createdAt" < ${end}
            GROUP BY "userId"
            HAVING count(*) >= ${minUnusedTokens}`;
    }

    private signalUsers(
        source: Prisma.Sql,
        signal: EnumAnalyticFraudContributingSignal
    ): Prisma.Sql {
        return Prisma.sql`SELECT "userId", ${signal}::text AS signal FROM (${source}) source`;
    }

    private riskSignals(options: IAnalyticRiskScoreOptions): Prisma.Sql {
        const { now } = options;
        const lookback = this.windowBefore(now, options.riskScore.lookbackInMs);
        const credentialStuffingRange = this.windowBefore(
            now,
            options.credentialStuffing.windowInMs
        );
        const massRegistrationRange = this.windowBefore(
            now,
            options.massRegistration.windowInMs
        );
        const forgotPasswordRange = this.windowBefore(
            now,
            options.forgotPasswordTokenAbuse.windowInMs
        );
        const nearLockout = this.nearLockoutUsers(
            options.nearLockoutMinAttempt,
            now
        );
        const sessionAfterAdmin = this.sessionAfterAdmin(
            lookback,
            options.sessionAfterAdmin.sessionAfterAdminRevokeInMs
        );
        const impossibleTravel = this.analyticSqlUtil.impossibleTravel(
            lookback,
            options.impossibleTravel
        );
        const accountTakeover = this.accountTakeover(
            lookback,
            options.accountTakeover.newDeviceAfterPasswordChangeInMs
        );
        const credentialStuffing = this.credentialStuffingUsers(
            credentialStuffingRange,
            options.credentialStuffing.minUniqueAccounts
        );
        const sharedFingerprint = this.sharedFingerprintUsers(
            options.sharedFingerprint.minUsersPerFingerprint
        );
        const massRegistration = this.massRegistrationUsers(
            massRegistrationRange,
            options.massRegistration.minAccountsPerIp
        );
        const forgotPasswordAbuse = this.forgotPasswordAbuseUsers(
            forgotPasswordRange,
            options.forgotPasswordTokenAbuse.minUnusedTokens
        );
        const signal = EnumAnalyticFraudContributingSignal;

        return Prisma.join(
            [
                this.signalUsers(nearLockout, signal.nearLockout),
                this.signalUsers(sessionAfterAdmin, signal.sessionAfterAdmin),
                this.signalUsers(impossibleTravel, signal.impossibleTravel),
                this.signalUsers(
                    accountTakeover,
                    signal.newDeviceAfterPasswordChange
                ),
                this.signalUsers(
                    credentialStuffing,
                    signal.credentialStuffingIp
                ),
                this.signalUsers(sharedFingerprint, signal.sharedFingerprint),
                this.signalUsers(massRegistration, signal.massRegistrationIp),
                this.signalUsers(
                    forgotPasswordAbuse,
                    signal.forgotPasswordAbuse
                ),
            ],
            ' UNION '
        );
    }

    private async countRows(source: Prisma.Sql): Promise<number> {
        const rows = await this.databaseService.client
            .$queryRaw`SELECT count(*)::int AS n FROM (${source}) g`;
        const parsed = AnalyticFraudCountQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return parsed.data[0]?.n ?? 0;
    }

    private async countIp(
        actions: EnumActivityLogAction[],
        range: IAnalyticDateRange,
        minCount: number
    ): Promise<number> {
        const rows = await this.databaseService.client.activityLog.groupBy({
            by: ['ipAddress'],
            where: {
                action: { in: actions },
                ipAddress: { not: null },
                createdAt: { gte: range.startDate, lt: range.endDate },
            },
            having: { ipAddress: { _count: { gte: minCount } } },
        });

        return rows.length;
    }

    private async findIpOffset(
        actions: EnumActivityLogAction[],
        range: IAnalyticDateRange,
        minCount: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticMassRegistration>> {
        const order = this.analyticSqlUtil.groupOrder(params.orderBy, 'count');
        const [rows, total] = await Promise.all([
            this.databaseService.client.activityLog.groupBy({
                by: ['ipAddress'],
                where: {
                    action: { in: actions },
                    ipAddress: { not: null },
                    createdAt: { gte: range.startDate, lt: range.endDate },
                },
                having: { ipAddress: { _count: { gte: minCount } } },
                _count: { ipAddress: true },
                orderBy: order.map(({ isCount, direction }) =>
                    isCount
                        ? { _count: { ipAddress: direction } }
                        : { ipAddress: direction }
                ),
                skip: params.skip,
                take: params.limit,
            }),
            this.countIp(actions, range, minCount),
        ]);
        const data = rows.map(row => ({
            key: row.ipAddress!,
            count: row._count.ipAddress,
        }));

        return this.paginationOffsetUtil.page(data, total, params);
    }

    async countCredentialStuffing(
        range: IAnalyticDateRange,
        minUniqueAccounts: number
    ): Promise<number> {
        const source = this.credentialStuffing(range, minUniqueAccounts);

        return this.countRows(source);
    }

    async findCredentialStuffingOffset(
        range: IAnalyticDateRange,
        minUniqueAccounts: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticCredentialStuffing>> {
        const source = this.credentialStuffing(range, minUniqueAccounts);
        const query = this.analyticSqlUtil.page(source, params, 'ipAddress');
        const [rows, total] = await Promise.all([
            this.databaseService.client.$queryRaw(query),
            this.countRows(source),
        ]);
        const parsed = AnalyticCredentialStuffingQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return this.paginationOffsetUtil.page(parsed.data, total, params);
    }

    async countAccountTakeover(
        range: IAnalyticDateRange,
        newDeviceAfterPasswordChangeInMs: number
    ): Promise<number> {
        const source = this.accountTakeover(
            range,
            newDeviceAfterPasswordChangeInMs
        );

        return this.countRows(source);
    }

    async findAccountTakeoverOffset(
        range: IAnalyticDateRange,
        newDeviceAfterPasswordChangeInMs: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticAccountTakeover>> {
        const source = this.accountTakeover(
            range,
            newDeviceAfterPasswordChangeInMs
        );
        const query = this.analyticSqlUtil.page(source, params, 'id');
        const [rows, total] = await Promise.all([
            this.databaseService.client.$queryRaw(query),
            this.countRows(source),
        ]);
        const parsed = AnalyticAccountTakeoverQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        const data = parsed.data.map(row => ({
            userId: row.userId,
            indicatorCodes: [
                EnumAnalyticFraudContributingSignal.newDeviceAfterPasswordChange,
            ],
            passwordChangedAt: row.passwordChangedAt,
        }));

        return this.paginationOffsetUtil.page(data, total, params);
    }

    async countSessionAfterAdmin(
        range: IAnalyticDateRange,
        sessionAfterAdminRevokeInMs: number
    ): Promise<number> {
        const source = this.sessionAfterAdmin(
            range,
            sessionAfterAdminRevokeInMs
        );

        return this.countRows(source);
    }

    async findSessionAfterAdminOffset(
        range: IAnalyticDateRange,
        sessionAfterAdminRevokeInMs: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticSessionAfterAdmin>> {
        const source = this.sessionAfterAdmin(
            range,
            sessionAfterAdminRevokeInMs
        );
        const query = this.analyticSqlUtil.page(source, params, 'id');
        const [rows, total] = await Promise.all([
            this.databaseService.client.$queryRaw(query),
            this.countRows(source),
        ]);
        const parsed = AnalyticSessionAfterAdminQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return this.paginationOffsetUtil.page(parsed.data, total, params);
    }

    async findSharedFingerprints(
        minUsersPerFingerprint: number
    ): Promise<IAnalyticSharedFingerprint[]> {
        const rows = await this.databaseService.client.$queryRaw`
            SELECT
                devices.fingerprint,
                count(*)::int AS "userCount",
                array_agg(owned."userId"::text ORDER BY owned."userId") AS "userIds"
            FROM device_ownerships owned
            JOIN devices ON devices.id = owned."deviceId"
            WHERE NOT owned."isRevoked"
            GROUP BY devices.id, devices.fingerprint
            HAVING count(*) >= ${minUsersPerFingerprint}`;
        const parsed = AnalyticSharedFingerprintQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return parsed.data;
    }

    async countMassRegistration(
        range: IAnalyticDateRange,
        minAccountsPerIp: number
    ): Promise<number> {
        return this.countIp(
            AnalyticMassRegistrationActions,
            range,
            minAccountsPerIp
        );
    }

    async findMassRegistrationOffset(
        range: IAnalyticDateRange,
        minAccountsPerIp: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticMassRegistration>> {
        return this.findIpOffset(
            AnalyticMassRegistrationActions,
            range,
            minAccountsPerIp,
            params
        );
    }

    async countPasswordResetEnumeration(
        range: IAnalyticDateRange,
        minRequestsPerIp: number
    ): Promise<number> {
        return this.countIp(
            [EnumActivityLogAction.userPasswordResetRequested],
            range,
            minRequestsPerIp
        );
    }

    async findPasswordResetEnumerationOffset(
        range: IAnalyticDateRange,
        minRequestsPerIp: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticPasswordResetEnumeration>> {
        return this.findIpOffset(
            [EnumActivityLogAction.userPasswordResetRequested],
            range,
            minRequestsPerIp,
            params
        );
    }

    async countForgotPasswordAbuse(
        range: IAnalyticDateRange,
        minUnusedTokens: number
    ): Promise<number> {
        const rows = await this.databaseService.client.forgotPassword.groupBy({
            by: ['userId'],
            where: {
                isUsed: false,
                createdAt: { gte: range.startDate, lt: range.endDate },
            },
            having: { userId: { _count: { gte: minUnusedTokens } } },
        });

        return rows.length;
    }

    async findForgotPasswordAbuseOffset(
        range: IAnalyticDateRange,
        minUnusedTokens: number,
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticForgotPasswordAbuse>> {
        const order = this.analyticSqlUtil.groupOrder(
            params.orderBy,
            'tokenCount'
        );
        const [rows, total] = await Promise.all([
            this.databaseService.client.forgotPassword.groupBy({
                by: ['userId'],
                where: {
                    isUsed: false,
                    createdAt: { gte: range.startDate, lt: range.endDate },
                },
                having: { userId: { _count: { gte: minUnusedTokens } } },
                _count: { userId: true },
                orderBy: order.map(({ isCount, direction }) =>
                    isCount
                        ? { _count: { userId: direction } }
                        : { userId: direction }
                ),
                skip: params.skip,
                take: params.limit,
            }),
            this.countForgotPasswordAbuse(range, minUnusedTokens),
        ]);
        const data = rows.map(row => ({
            userId: row.userId,
            tokenCount: row._count.userId,
        }));

        return this.paginationOffsetUtil.page(data, total, params);
    }

    async findRiskScoreByUser(
        userId: string
    ): Promise<IAnalyticSnapshotItem<IAnalyticFraudRiskScore> | null> {
        const rows = await this.databaseService.client.$queryRaw`
            SELECT header."computedAt", item.data
            FROM users
            LEFT JOIN analytic_snapshots header
                ON header.signal = ${EnumAnalyticSnapshotSignal.riskScore}::"EnumAnalyticSnapshotSignal"
            LEFT JOIN analytic_snapshot_items item
                ON item.signal = header.signal AND item."runId" = header."runId" AND item.key = users.id::text
            WHERE users.id = ${userId}::uuid AND users."deletedAt" IS NULL
            LIMIT 1`;
        const parsed = AnalyticRiskScoreUserQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        const [row] = parsed.data;
        if (row === undefined) {
            return null;
        }

        return { item: row.data, computedAt: row.computedAt };
    }

    async findRiskScoreCandidates(
        options: IAnalyticRiskScoreOptions
    ): Promise<IAnalyticSnapshotItemInput<IAnalyticFraudRiskScore>[]> {
        const { weights, bands } = options;
        const signals = Object.values(EnumAnalyticFraudContributingSignal);
        const signalWeights = signals.map(signal => weights[signal]);
        const hits = this.riskSignals(options);
        const rows = await this.databaseService.client.$queryRaw`
            WITH hits AS (${hits}), weights AS (
                SELECT * FROM unnest(${signals}::text[], ${signalWeights}::float8[]) WITH ORDINALITY AS w(signal, weight, position)
            ), scored AS (
                SELECT
                    hits."userId",
                    sum(weights.weight) AS score,
                    array_agg(weights.signal ORDER BY weights.position) AS signals
                FROM hits
                JOIN weights ON weights.signal = hits.signal
                JOIN users ON users.id = hits."userId" AND users."deletedAt" IS NULL
                GROUP BY hits."userId"
            )
            SELECT
                "userId",
                score,
                signals,
                CASE
                    WHEN score <= ${bands.monitorMax}::float8 THEN ${EnumAnalyticFraudBand.monitor}
                    WHEN score <= ${bands.reviewMax}::float8 THEN ${EnumAnalyticFraudBand.review}
                    WHEN score <= ${bands.elevateMax}::float8 THEN ${EnumAnalyticFraudBand.elevate}
                    ELSE ${EnumAnalyticFraudBand.critical}
                END AS band
            FROM scored
            WHERE score > 0`;
        const parsed = AnalyticRiskScoreQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        return parsed.data.map(row => ({
            key: row.userId,
            value: row.score,
            occurredAt: null,
            data: {
                userId: row.userId,
                score: row.score,
                band: row.band,
                contributingSignalCodes: row.signals,
            },
        }));
    }
}
