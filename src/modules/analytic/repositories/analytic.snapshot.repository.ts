import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { DatabaseService } from '@common/database/services/database.service';
import type { IPaginationQueryOffsetParams } from '@common/pagination/interfaces/pagination.interface';
import { PaginationOffsetUtil } from '@common/pagination/utils/pagination.offset.util';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { Prisma } from '@generated/prisma-client/client';
import type {
    AnalyticSnapshot,
    EnumAnalyticSnapshotSignal,
} from '@generated/prisma-client/client';
import { AnalyticSnapshotListQuerySchema } from '@modules/analytic/dtos/analytic.snapshot-list-query.dto';
import type {
    IAnalyticSnapshotHeaderInput,
    IAnalyticSnapshotItemInput,
    IAnalyticSnapshotValueFilter,
} from '@modules/analytic/interfaces/analytic.interface';
import type { IAnalyticSnapshotRepository } from '@modules/analytic/interfaces/analytic.snapshot-repository.interface';
import { AnalyticSqlUtil } from '@modules/analytic/utils/analytic.sql.util';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticSnapshotRepository implements IAnalyticSnapshotRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly paginationOffsetUtil: PaginationOffsetUtil,
        private readonly analyticSqlUtil: AnalyticSqlUtil
    ) {}

    async createItems(
        signal: EnumAnalyticSnapshotSignal,
        runId: string,
        runStartedAt: Date,
        items: IAnalyticSnapshotItemInput<Prisma.InputJsonObject>[]
    ): Promise<void> {
        await this.databaseService.client.analyticSnapshotItem.createMany({
            data: items.map(item => ({
                signal,
                runId,
                runStartedAt,
                key: item.key,
                value: item.value,
                occurredAt: item.occurredAt,
                data: item.data,
            })),
        });
    }

    async updateHeaderIfOlder(
        signal: EnumAnalyticSnapshotSignal,
        header: IAnalyticSnapshotHeaderInput
    ): Promise<boolean> {
        const { count } =
            await this.databaseService.client.analyticSnapshot.updateMany({
                where: { signal, startedAt: { lt: header.startedAt } },
                data: {
                    runId: header.runId,
                    startedAt: header.startedAt,
                    count: header.count,
                    metadata: header.metadata ?? Prisma.DbNull,
                    windowStart: header.windowStart,
                    windowEnd: header.windowEnd,
                    computedAt: header.computedAt,
                },
            });

        return count > 0;
    }

    async createHeader(
        signal: EnumAnalyticSnapshotSignal,
        header: IAnalyticSnapshotHeaderInput
    ): Promise<void> {
        await this.databaseService.client.analyticSnapshot.create({
            data: {
                signal,
                runId: header.runId,
                startedAt: header.startedAt,
                count: header.count,
                metadata: header.metadata ?? Prisma.DbNull,
                windowStart: header.windowStart,
                windowEnd: header.windowEnd,
                computedAt: header.computedAt,
            },
        });
    }

    async deleteItemsStartedBefore(
        signal: EnumAnalyticSnapshotSignal,
        startedAt: Date
    ): Promise<void> {
        await this.databaseService.client.analyticSnapshotItem.deleteMany({
            where: { signal, runStartedAt: { lt: startedAt } },
        });
    }

    async findHeader(
        signal: EnumAnalyticSnapshotSignal
    ): Promise<AnalyticSnapshot | null> {
        return this.databaseService.client.analyticSnapshot.findUnique({
            where: { signal },
        });
    }

    async findListOffset(
        signal: EnumAnalyticSnapshotSignal,
        params: IPaginationQueryOffsetParams,
        valueFilter: IAnalyticSnapshotValueFilter | null
    ): Promise<IResponsePaginationReturn<Prisma.JsonValue>> {
        const itemOrderBy = this.analyticSqlUtil.orderBy(
            params.orderBy,
            'id',
            'item'
        );
        const pageOrderBy = this.analyticSqlUtil.orderBy(
            params.orderBy,
            'id',
            'page'
        );
        const minValue =
            valueFilter === null
                ? Prisma.empty
                : Prisma.sql`AND item.value >= ${valueFilter.value.gte}::float8`;
        const ofRun = Prisma.sql`item.signal = header.signal AND item."runId" = header."runId" ${minValue}`;
        const rows = await this.databaseService.client.$queryRaw`
            SELECT header."computedAt", counted.total, page.id, page.data
            FROM analytic_snapshots header
            CROSS JOIN LATERAL (
                SELECT count(*)::int AS total FROM analytic_snapshot_items item WHERE ${ofRun}
            ) counted
            LEFT JOIN LATERAL (
                SELECT item.id, item.key, item.value, item."occurredAt", item.data
                FROM analytic_snapshot_items item
                WHERE ${ofRun}
                ORDER BY ${itemOrderBy}
                LIMIT ${params.limit} OFFSET ${params.skip}
            ) page ON true
            WHERE header.signal = ${signal}::"EnumAnalyticSnapshotSignal"
            ORDER BY ${pageOrderBy}`;
        const parsed = AnalyticSnapshotListQuerySchema.safeParse(rows);
        if (!parsed.success) {
            throw new AppUnknownException(parsed.error);
        }

        const [first] = parsed.data;
        if (first === undefined) {
            return this.paginationOffsetUtil.page([], 0, params);
        }

        const data = parsed.data.flatMap(row =>
            row.id === null ? [] : [row.data]
        );
        const page = this.paginationOffsetUtil.page(data, first.total, params);

        return { ...page, metadata: { computedAt: first.computedAt } };
    }
}
