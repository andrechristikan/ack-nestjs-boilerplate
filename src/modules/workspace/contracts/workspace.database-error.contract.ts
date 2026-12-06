import { Prisma } from '@generated/prisma-client/client';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { WorkspaceSlugAlreadyExistsException } from '@modules/workspace/exceptions/workspace.slug-already-exists.exception';

/** @public */
export const WorkspaceDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.uniqueConstraint]: {
        [Prisma.WorkspaceScalarFieldEnum.slug]:
            WorkspaceSlugAlreadyExistsException,
    },
} satisfies IDatabaseErrorContract;
