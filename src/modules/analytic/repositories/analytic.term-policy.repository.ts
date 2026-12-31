import { DatabaseService } from '@common/database/services/database.service';
import { EnumPaginationOrderDirectionType } from '@common/pagination/enums/pagination.enum';
import { EnumTermPolicyStatus, Prisma } from '@generated/prisma-client/client';
import type { EnumTermPolicyType } from '@generated/prisma-client/client';
import type { IAnalyticTermPolicyAcceptanceCount } from '@modules/analytic/interfaces/analytic.interface';
import type { IAnalyticTermPolicyRepository } from '@modules/analytic/interfaces/analytic.term-policy-repository.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class AnalyticTermPolicyRepository implements IAnalyticTermPolicyRepository {
    constructor(private readonly databaseService: DatabaseService) {}

    private acceptanceCountSelect(
        startDate: Date | null,
        endDate: Date | null
    ): {
        _count: {
            select: {
                userAcceptances: {
                    where: Prisma.TermPolicyUserAcceptanceWhereInput;
                };
            };
        };
    } {
        return {
            _count: {
                select: {
                    userAcceptances: {
                        where: {
                            ...(startDate !== null &&
                                endDate !== null && {
                                    acceptedAt: { gte: startDate, lt: endDate },
                                }),
                        },
                    },
                },
            },
        };
    }

    async findAcceptanceCounts(
        types: EnumTermPolicyType[],
        startDate: Date | null,
        endDate: Date | null
    ): Promise<IAnalyticTermPolicyAcceptanceCount> {
        const select = this.acceptanceCountSelect(startDate, endDate);
        const [policies, users] = await Promise.all([
            this.databaseService.client.termPolicy.findMany({
                where: {
                    type: { in: types },
                    status: EnumTermPolicyStatus.published,
                },
                distinct: [Prisma.TermPolicyScalarFieldEnum.type],
                orderBy: [
                    { type: EnumPaginationOrderDirectionType.asc },
                    { version: EnumPaginationOrderDirectionType.desc },
                ],
                select,
            }),
            this.databaseService.client.user.count({
                where: { deletedAt: null },
            }),
        ]);

        return {
            published: policies.length,
            acceptances: policies.reduce(
                (total, policy) => total + policy._count.userAcceptances,
                0
            ),
            users,
        };
    }
}
