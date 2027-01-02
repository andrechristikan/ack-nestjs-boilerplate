import { Prisma } from '@generated/prisma-client/client';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { WorkspaceInviteReferenceExistException } from '@modules/workspace/exceptions/workspace.invite-reference-exist.exception';
import { WorkspaceInviteDuplicateException } from '@modules/workspace/exceptions/workspace.invite-duplicate.exception';

/** @public */
export const WorkspaceInviteDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.uniqueConstraint]: {
        [Prisma.WorkspaceInviteScalarFieldEnum.reference]:
            WorkspaceInviteReferenceExistException,
        [Prisma.WorkspaceInviteScalarFieldEnum.nonce]:
            WorkspaceInviteDuplicateException,
    },
} satisfies IDatabaseErrorContract;
