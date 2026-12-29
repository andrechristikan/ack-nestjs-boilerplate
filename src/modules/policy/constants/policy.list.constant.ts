import { EnumPaginationOrderDirectionType } from '@common/pagination/enums/pagination.enum';
import type { IPaginationOrderByPresets } from '@common/pagination/interfaces/pagination.interface';
import { Prisma } from '@generated/prisma-client/client';
import {
    EnumPolicyCursorOrderBy,
    EnumPolicyOrderBy,
} from '@modules/policy/enums/policy.enum';

/** @public */
export const PolicyOrderBy = {
    [EnumPolicyOrderBy.subject]: [
        {
            [Prisma.PolicyScalarFieldEnum.subject]:
                EnumPaginationOrderDirectionType.asc,
        },
    ],
} as const satisfies IPaginationOrderByPresets<
    Prisma.PolicyScalarFieldEnum,
    EnumPolicyOrderBy
>;

/** @public */
export const PolicyCursorOrderBy = {
    [EnumPolicyCursorOrderBy.latest]: [
        {
            [Prisma.PolicyScalarFieldEnum.createdAt]:
                EnumPaginationOrderDirectionType.desc,
        },
    ],
} as const satisfies IPaginationOrderByPresets<
    Prisma.PolicyScalarFieldEnum,
    EnumPolicyCursorOrderBy
>;

/** @public */
export const PolicySystemListCursorScope = 'PolicySystemListCursorScope';
