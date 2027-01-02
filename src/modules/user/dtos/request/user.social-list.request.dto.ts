import { z } from 'zod';
import { PaginationCursorQuerySchema } from '@common/pagination/dtos/pagination.cursor-query.dto';
import { EnumUserSocialCursorOrderBy } from '@modules/user/enums/user.enum';

/** @public */
export const UserSocialListRequestSchema = PaginationCursorQuerySchema.omit({
    search: true,
}).extend({
    orderBy: z
        .union([z.enum(EnumUserSocialCursorOrderBy), z.literal('')])
        .optional()
        .meta({
            description: `Sort preset name. Available presets: ${Object.values(EnumUserSocialCursorOrderBy).join(', ')}. An empty or absent value uses \`${EnumUserSocialCursorOrderBy.latest}\`.`,
            example: EnumUserSocialCursorOrderBy.latest,
        }),
});

/** @public */
export type UserSocialListRequestDto = z.infer<
    typeof UserSocialListRequestSchema
>;
