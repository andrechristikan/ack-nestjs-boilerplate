import { DatabaseService } from '@common/database/services/database.service';
import { DatabaseUtil } from '@common/database/utils/database.util';
import type {
    IPaginationCursorReturn,
    IPaginationQueryCursorParams,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import { PaginationService } from '@common/pagination/services/pagination.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type {
    IActivityLog,
    IActivityLogCreate,
} from '@modules/activity-log/interfaces/activity-log.interface';
import {
    ActivityLogRefSelect,
    ActivityLogWithUserInclude,
} from '@modules/activity-log/constants/activity-log.constant';
import type { IActivityLogRepository } from '@modules/activity-log/interfaces/activity-log.repository.interface';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@generated/prisma-client/client';

@Injectable()
export class ActivityLogRepository implements IActivityLogRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly paginationService: PaginationService,
        private readonly databaseUtil: DatabaseUtil
    ) {}

    private buildUserScopedWhere(
        userId: string,
        where: Prisma.ActivityLogWhereInput | null
    ): Prisma.ActivityLogWhereInput {
        return {
            AND: [...(where !== null ? [where] : []), { userId }],
        };
    }

    private buildWorkspaceScopedWhere(
        workspaceId: string,
        userId: string | null,
        where: Prisma.ActivityLogWhereInput | null
    ): Prisma.ActivityLogWhereInput {
        return {
            AND: [
                ...(where !== null ? [where] : []),
                { workspaceId },
                ...(userId !== null ? [{ userId }] : []),
            ],
        };
    }

    private buildApiKeyScopedWhere(
        apiKeyId: string,
        where: Prisma.ActivityLogWhereInput | null
    ): Prisma.ActivityLogWhereInput {
        return {
            AND: [...(where !== null ? [where] : []), { apiKeyId }],
        };
    }

    private mapCreateManyData(
        rows: IActivityLogCreate[]
    ): Prisma.ActivityLogCreateManyInput[] {
        return rows.map(
            ({
                id,
                userId,
                createdBy,
                workspaceId,
                apiKeyId,
                action,
                description,
                requestLog: { ipAddress, userAgent, geoLocation },
                metadata,
                createdAt,
            }) => {
                const plainUserAgent =
                    this.databaseUtil.toPlainObject(userAgent);
                const plainGeoLocation =
                    this.databaseUtil.toPlainObject(geoLocation);

                return {
                    id,
                    userId,
                    workspaceId,
                    apiKeyId,
                    action,
                    ipAddress,
                    userAgent: plainUserAgent,
                    geoLocation: plainGeoLocation,
                    description,
                    metadata:
                        Object.keys(metadata).length > 0
                            ? (metadata as Prisma.InputJsonValue)
                            : Prisma.DbNull,
                    createdBy,
                    createdAt,
                };
            }
        );
    }

    async findUserScopedWithPaginationOffset(
        userId: string,
        { where, ...params }: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IActivityLog>> {
        const scopedWhere = this.buildUserScopedWhere(userId, where ?? null);

        return this.paginationService.offset(
            this.databaseService.client.activityLog,
            {
                ...params,
                where: scopedWhere,
                include: ActivityLogWithUserInclude,
            }
        );
    }

    async findUserScopedWithPaginationCursor(
        userId: string,
        { where, ...params }: IPaginationQueryCursorParams
    ): Promise<IPaginationCursorReturn<IActivityLog>> {
        const scopedWhere = this.buildUserScopedWhere(userId, where ?? null);

        return this.paginationService.cursor(
            this.databaseService.client.activityLog,
            {
                ...params,
                where: scopedWhere,
                include: ActivityLogWithUserInclude,
            }
        );
    }

    async findByWorkspaceWithPaginationOffset(
        workspaceId: string,
        userId: string | null,
        { where, ...params }: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IActivityLog>> {
        const scopedWhere = this.buildWorkspaceScopedWhere(
            workspaceId,
            userId,
            where ?? null
        );

        return this.paginationService.offset(
            this.databaseService.client.activityLog,
            {
                ...params,
                where: scopedWhere,
                include: ActivityLogWithUserInclude,
            }
        );
    }

    async findByWorkspaceWithPaginationCursor(
        workspaceId: string,
        userId: string | null,
        { where, ...params }: IPaginationQueryCursorParams
    ): Promise<IPaginationCursorReturn<IActivityLog>> {
        const scopedWhere = this.buildWorkspaceScopedWhere(
            workspaceId,
            userId,
            where ?? null
        );

        return this.paginationService.cursor(
            this.databaseService.client.activityLog,
            {
                ...params,
                where: scopedWhere,
                include: ActivityLogWithUserInclude,
            }
        );
    }

    async findByApiKeyWithPaginationOffset(
        apiKeyId: string,
        { where, ...params }: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IActivityLog>> {
        const scopedWhere = this.buildApiKeyScopedWhere(
            apiKeyId,
            where ?? null
        );

        return this.paginationService.offset(
            this.databaseService.client.activityLog,
            {
                ...params,
                where: scopedWhere,
                include: ActivityLogWithUserInclude,
            }
        );
    }

    async createMany(rows: IActivityLogCreate[]): Promise<void> {
        const ids = rows.map(({ id }) => id);

        const existing = await this.databaseService.client.activityLog.findMany(
            {
                where: { id: { in: ids } },
                select: ActivityLogRefSelect,
            }
        );
        const existingIds = new Set(existing.map(row => row.id));
        const absentRows = rows.filter(({ id }) => !existingIds.has(id));
        if (absentRows.length === 0) {
            return;
        }

        const data = this.mapCreateManyData(absentRows);
        await this.databaseService.client.activityLog.createMany({ data });
    }

    async deleteExpiredBefore(threshold: Date): Promise<number> {
        const { count } =
            await this.databaseService.client.activityLog.deleteMany({
                where: { createdAt: { lt: threshold } },
            });

        return count;
    }
}
