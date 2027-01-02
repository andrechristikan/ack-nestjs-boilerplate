import { Prisma } from '@generated/prisma-client/client';
import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { TermPolicyAlreadyAcceptedException } from '@modules/term-policy/exceptions/term-policy.already-accepted.exception';

/** @public */
export const TermPolicyDatabaseErrorContract = {
    [EnumDatabasePrismaErrorCode.uniqueConstraint]: {
        [Prisma.TermPolicyUserAcceptanceScalarFieldEnum.termPolicyId]:
            TermPolicyAlreadyAcceptedException,
    },
} satisfies IDatabaseErrorContract;
