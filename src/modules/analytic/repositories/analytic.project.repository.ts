import { DatabaseService } from '@common/database/services/database.service';
import { EnumPaginationOrderDirectionType } from '@common/pagination/enums/pagination.enum';
import type { IAnalyticProjectCreation } from '@modules/analytic/interfaces/analytic.interface';
import type { IAnalyticProjectRepository } from '@modules/analytic/interfaces/analytic.project-repository.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticProjectRepository implements IAnalyticProjectRepository {
    constructor(private readonly databaseService: DatabaseService) {}

    async findCreation(
        startDate: Date,
        endDate: Date,
        perWorkspaceLimit: number
    ): Promise<IAnalyticProjectCreation> {
        const where = {
            deletedAt: null,
            createdAt: { gte: startDate, lt: endDate },
        };
        const [created, rows] = await Promise.all([
            this.databaseService.client.project.count({ where }),
            this.databaseService.client.project.groupBy({
                by: ['workspaceId'],
                where,
                _count: { workspaceId: true },
                orderBy: [
                    {
                        _count: {
                            workspaceId: EnumPaginationOrderDirectionType.desc,
                        },
                    },
                    { workspaceId: EnumPaginationOrderDirectionType.asc },
                ],
                take: perWorkspaceLimit,
            }),
        ]);

        return {
            created,
            perWorkspace: rows.map(row => ({
                workspaceId: row.workspaceId,
                count: row._count.workspaceId,
            })),
        };
    }
}
