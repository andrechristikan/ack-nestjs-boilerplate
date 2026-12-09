import { Prisma } from '@generated/prisma-client/client';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { RoleExistException } from '@modules/role/exceptions/role.exist.exception';

/** @public */
export const RoleDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.uniqueConstraint]: {
        [Prisma.RoleScalarFieldEnum.name]: RoleExistException,
    },
} satisfies IDatabaseErrorContract;
