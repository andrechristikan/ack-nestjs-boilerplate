import { z } from 'zod';
import { UserReauthenticationRequestSchema } from '@modules/user/dtos/request/user.reauthentication.request.dto';

/** @alias */
export const UserUpdatePrimaryMobileNumberRequestSchema =
    UserReauthenticationRequestSchema;

/** @public */
export type UserUpdatePrimaryMobileNumberRequestDto = z.infer<
    typeof UserUpdatePrimaryMobileNumberRequestSchema
>;
