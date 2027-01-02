import { z } from 'zod';
import { PaginationCursorQuerySchema } from '@common/pagination/dtos/pagination.cursor-query.dto';
import { EnumPolicyCursorOrderBy } from '@modules/policy/enums/policy.enum';

/** @public */
export const PolicySystemListRequestSchema = PaginationCursorQuerySchema.omit({
    search: true,
}).extend({
    orderBy: z
        .union([z.enum(EnumPolicyCursorOrderBy), z.literal('')])
        .optional()
        .meta({
            description: `Sort preset name. Available presets: ${Object.values(EnumPolicyCursorOrderBy).join(', ')}. An empty or absent value uses \`${EnumPolicyCursorOrderBy.latest}\`.`,
            example: EnumPolicyCursorOrderBy.latest,
        }),
});

/** @public */
export type PolicySystemListRequestDto = z.infer<
    typeof PolicySystemListRequestSchema
>;
