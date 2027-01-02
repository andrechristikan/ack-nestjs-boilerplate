import { z } from 'zod';
import { UserSchema } from '@modules/user/dtos/user.dto';
import { UserRefResponseSchema } from '@modules/user/dtos/response/user.ref.response.dto';

/** @public */
export const UserMemberResponseSchema = UserRefResponseSchema.extend({
    email: UserSchema.shape.email,
});

/** @public */
export type UserMemberResponseDto = z.infer<typeof UserMemberResponseSchema>;
