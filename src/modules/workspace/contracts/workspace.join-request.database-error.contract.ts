import { Prisma } from '@generated/prisma-client/client';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { WorkspaceJoinRequestAlreadyProcessedException } from '@modules/workspace/exceptions/workspace.join-request-already-processed.exception';
import { WorkspaceJoinRequestDuplicateException } from '@modules/workspace/exceptions/workspace.join-request-duplicate.exception';

/** @public */
export const WorkspaceJoinRequestDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.recordNotFound]:
        WorkspaceJoinRequestAlreadyProcessedException,
    [EnumDatabasePrismaErrorCode.uniqueConstraint]: {
        [Prisma.WorkspaceJoinRequestScalarFieldEnum.nonce]:
            WorkspaceJoinRequestDuplicateException,
    },
} satisfies IDatabaseErrorContract;
