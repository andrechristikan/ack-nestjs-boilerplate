import { z } from 'zod';
import { PaginationCursorQuerySchema } from '@common/pagination/dtos/pagination.cursor-query.dto';
import { EnumTermPolicyOrderBy } from '@modules/term-policy/enums/term-policy.enum';

/** @public */
export const TermPolicyPendingListRequestSchema =
    PaginationCursorQuerySchema.omit({ search: true }).extend({
        orderBy: z
            .union([z.enum(EnumTermPolicyOrderBy), z.literal('')])
            .optional()
            .meta({
                description: `Sort preset name. Available presets: ${Object.values(EnumTermPolicyOrderBy).join(', ')}. An empty or absent value uses \`${EnumTermPolicyOrderBy.latest}\`.`,
                example: EnumTermPolicyOrderBy.latest,
            }),
    });

/** @public */
export type TermPolicyPendingListRequestDto = z.infer<
    typeof TermPolicyPendingListRequestSchema
>;
