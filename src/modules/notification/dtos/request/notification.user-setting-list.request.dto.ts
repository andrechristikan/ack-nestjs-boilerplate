import { z } from 'zod';
import { PaginationCursorQuerySchema } from '@common/pagination/dtos/pagination.cursor-query.dto';
import { EnumNotificationUserSettingOrderBy } from '@modules/notification/enums/notification.enum';

/** @public */
export const NotificationUserSettingListRequestSchema =
    PaginationCursorQuerySchema.omit({
        search: true,
    }).extend({
        orderBy: z
            .union([z.enum(EnumNotificationUserSettingOrderBy), z.literal('')])
            .optional()
            .meta({
                description: `Sort preset name. Available presets: ${Object.values(EnumNotificationUserSettingOrderBy).join(', ')}. An empty or absent value uses \`${EnumNotificationUserSettingOrderBy.latest}\`.`,
                example: EnumNotificationUserSettingOrderBy.latest,
            }),
    });

/** @public */
export type NotificationUserSettingListRequestDto = z.infer<
    typeof NotificationUserSettingListRequestSchema
>;
