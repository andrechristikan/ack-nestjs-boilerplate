import { z } from 'zod';
import { AuthSocialGoogleRequestSchema } from '@modules/auth/dtos/request/auth.social-google.request.dto';
import { UserCreateSocialRequestSchema } from '@modules/user/dtos/request/user.create-social.request.dto';

/** @public */
export const UserCreateSocialGoogleRequestSchema =
    UserCreateSocialRequestSchema.extend(AuthSocialGoogleRequestSchema.shape);

/** @public */
export type UserCreateSocialGoogleRequestDto = z.infer<
    typeof UserCreateSocialGoogleRequestSchema
>;
