import { z } from 'zod';
import { UserSchema } from '@modules/user/dtos/user.dto';
import { UserRefResponseSchema } from '@modules/user/dtos/response/user.ref.response.dto';

/** @public */
export const WorkspaceMemberUserResponseSchema = UserRefResponseSchema.extend({
    email: UserSchema.shape.email,
});

/** @public */
export type WorkspaceMemberUserResponseDto = z.infer<
    typeof WorkspaceMemberUserResponseSchema
>;
