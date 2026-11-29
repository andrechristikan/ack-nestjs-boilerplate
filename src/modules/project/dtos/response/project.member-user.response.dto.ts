import { z } from 'zod';
import { UserSchema } from '@modules/user/dtos/user.dto';
import { UserRefResponseSchema } from '@modules/user/dtos/response/user.ref.response.dto';

/** @public */
export const ProjectMemberUserResponseSchema = UserRefResponseSchema.extend({
    email: UserSchema.shape.email,
});

/** @public */
export type ProjectMemberUserResponseDto = z.infer<
    typeof ProjectMemberUserResponseSchema
>;
