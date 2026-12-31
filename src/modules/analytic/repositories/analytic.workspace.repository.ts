import { DatabaseService } from '@common/database/services/database.service';
import type { IPaginationQueryOffsetParams } from '@common/pagination/interfaces/pagination.interface';
import { PaginationOffsetUtil } from '@common/pagination/utils/pagination.offset.util';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type {
    EnumActivityLogAction,
    Prisma,
} from '@generated/prisma-client/client';
import type {
    IAnalyticRoleCount,
    IAnalyticSnapshotItemInput,
    IAnalyticStatusCount,
    IAnalyticWorkspaceCount,
    IAnalyticWorkspaceSummary,
} from '@modules/analytic/interfaces/analytic.interface';
import type { IAnalyticWorkspaceRepository } from '@modules/analytic/interfaces/analytic.workspace-repository.interface';
import { AnalyticSqlUtil } from '@modules/analytic/utils/analytic.sql.util';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticWorkspaceRepository implements IAnalyticWorkspaceRepository {
    constructor(
        private readonly databaseService: DatabaseService,
        private readonly paginationOffsetUtil: PaginationOffsetUtil,
        private readonly analyticSqlUtil: AnalyticSqlUtil
    ) {}

    private summarySelect(activityLogWhere: Prisma.ActivityLogWhereInput): {
        _count: {
            select: {
                members: true;
                projects: { where: Prisma.ProjectWhereInput };
                activityLogs: { where: Prisma.ActivityLogWhereInput };
            };
        };
    } {
        return {
            _count: {
                select: {
                    members: true,
                    projects: { where: { deletedAt: null } },
                    activityLogs: { where: activityLogWhere },
                },
            },
        };
    }

    async countCreated(startDate: Date, endDate: Date): Promise<number> {
        return this.databaseService.client.workspace.count({
            where: {
                deletedAt: null,
                createdAt: { gte: startDate, lt: endDate },
            },
        });
    }

    async groupInviteFunnel(
        startDate: Date,
        endDate: Date,
        workspaceId: string | null
    ): Promise<IAnalyticStatusCount[]> {
        const rows = await this.databaseService.client.workspaceInvite.groupBy({
            by: ['status'],
            where: {
                createdAt: { gte: startDate, lt: endDate },
                ...(workspaceId !== null && { workspaceId }),
            },
            _count: { _all: true },
        });

        return rows.map(row => ({
            status: row.status,
            count: row._count._all,
        }));
    }

    async groupJoinOutcomes(
        startDate: Date,
        endDate: Date,
        workspaceId: string | null
    ): Promise<IAnalyticStatusCount[]> {
        const rows =
            await this.databaseService.client.workspaceJoinRequest.groupBy({
                by: ['status'],
                where: {
                    createdAt: { gte: startDate, lt: endDate },
                    ...(workspaceId !== null && { workspaceId }),
                },
                _count: { _all: true },
            });

        return rows.map(row => ({
            status: row.status,
            count: row._count._all,
        }));
    }

    async findMembership(): Promise<
        IAnalyticSnapshotItemInput<IAnalyticWorkspaceCount>[]
    > {
        const rows = await this.databaseService.client.workspaceMember.groupBy({
            by: ['workspaceId'],
            where: { workspace: { deletedAt: null } },
            _count: { _all: true },
        });

        return rows.map(({ workspaceId, _count: { _all: count } }) => ({
            key: workspaceId,
            value: count,
            occurredAt: null,
            data: { workspaceId, count },
        }));
    }

    async groupActivityVolume(
        startDate: Date,
        endDate: Date,
        excludedActions: EnumActivityLogAction[],
        params: IPaginationQueryOffsetParams
    ): Promise<IResponsePaginationReturn<IAnalyticWorkspaceCount>> {
        const activityLogWhere = {
            action: { notIn: excludedActions },
            createdAt: { gte: startDate, lt: endDate },
        };
        const order = this.analyticSqlUtil.groupOrder(params.orderBy, 'count');
        const [rows, total] = await Promise.all([
            this.databaseService.client.activityLog.groupBy({
                by: ['workspaceId'],
                where: {
                    ...activityLogWhere,
                    workspaceId: { not: null },
                    workspace: { deletedAt: null },
                },
                _count: { workspaceId: true },
                orderBy: order.map(({ isCount, direction }) =>
                    isCount
                        ? { _count: { workspaceId: direction } }
                        : { workspaceId: direction }
                ),
                skip: params.skip,
                take: params.limit,
            }),
            this.databaseService.client.workspace.count({
                where: {
                    deletedAt: null,
                    activityLogs: { some: activityLogWhere },
                },
            }),
        ]);
        const data = rows.map(row => ({
            workspaceId: row.workspaceId!,
            count: row._count.workspaceId,
        }));

        return this.paginationOffsetUtil.page(data, total, params);
    }

    async groupMemberRoles(workspaceId: string): Promise<IAnalyticRoleCount[]> {
        const rows = await this.databaseService.client.workspaceMember.groupBy({
            by: ['role'],
            where: { workspaceId, workspace: { deletedAt: null } },
            _count: { _all: true },
        });

        return rows.map(row => ({ role: row.role, count: row._count._all }));
    }

    async findSummary(
        workspaceId: string,
        startDate: Date | null,
        endDate: Date | null,
        excludedActions: EnumActivityLogAction[]
    ): Promise<IAnalyticWorkspaceSummary> {
        const select = this.summarySelect({
            action: { notIn: excludedActions },
            ...(startDate !== null &&
                endDate !== null && {
                    createdAt: { gte: startDate, lt: endDate },
                }),
        });
        const workspace =
            await this.databaseService.client.workspace.findUnique({
                where: { id: workspaceId },
                select,
            });

        return {
            memberCount: workspace?._count.members ?? 0,
            projectCount: workspace?._count.projects ?? 0,
            activityCount: workspace?._count.activityLogs ?? 0,
        };
    }
}
