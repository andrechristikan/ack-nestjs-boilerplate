import { z } from 'zod';
import { DatabaseResponseSchema } from '@common/database/dtos/response/database.response.dto';
import { EnumUserSocialProvider } from '@generated/prisma-client/client';

/** @public */
export const UserSocialResponseSchema = DatabaseResponseSchema.pick({
    id: true,
    createdAt: true,
    updatedAt: true,
}).extend({
    provider: z.enum(EnumUserSocialProvider).meta({
        description: 'Linked social provider',
        example: EnumUserSocialProvider.socialGoogle,
    }),
});

/** @public */
export type UserSocialResponseDto = z.infer<typeof UserSocialResponseSchema>;
