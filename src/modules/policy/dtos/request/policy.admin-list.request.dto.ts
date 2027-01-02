import { z } from 'zod';
import { PaginationOffsetQuerySchema } from '@common/pagination/dtos/pagination.offset-query.dto';
import { EnumPolicyOrderBy } from '@modules/policy/enums/policy.enum';

/** @public */
export const PolicyAdminListRequestSchema = PaginationOffsetQuerySchema.omit({
    search: true,
}).extend({
    orderBy: z
        .union([z.enum(EnumPolicyOrderBy), z.literal('')])
        .optional()
        .meta({
            description: `Sort preset name. Available presets: ${Object.values(EnumPolicyOrderBy).join(', ')}. An empty or absent value uses \`${EnumPolicyOrderBy.subject}\`.`,
            example: EnumPolicyOrderBy.subject,
        }),
});

/** @public */
export type PolicyAdminListRequestDto = z.infer<
    typeof PolicyAdminListRequestSchema
>;
