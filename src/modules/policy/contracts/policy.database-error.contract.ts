import { Prisma } from '@generated/prisma-client/client';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { PolicyNotFoundException } from '@modules/policy/exceptions/policy.not-found.exception';
import { PolicyExistException } from '@modules/policy/exceptions/policy.exist.exception';

/** @public */
export const PolicyDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.recordNotFound]: PolicyNotFoundException,
    [EnumDatabasePrismaErrorCode.uniqueConstraint]: {
        [Prisma.PolicyScalarFieldEnum.subject]: PolicyExistException,
    },
} satisfies IDatabaseErrorContract;
