import { Prisma } from '@generated/prisma-client/client';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { ProjectSlugAlreadyExistsException } from '@modules/project/exceptions/project.slug-already-exists.exception';

/** @public */
export const ProjectDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.uniqueConstraint]: {
        [Prisma.ProjectScalarFieldEnum.slug]: ProjectSlugAlreadyExistsException,
    },
} satisfies IDatabaseErrorContract;
