import { HelperNumberDigitsRegex } from '@common/helper/constants/helper.constant';
import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { z } from 'zod';
import { UserReauthenticationRequestSchema } from '@modules/user/dtos/request/user.reauthentication.request.dto';

/** @public */
export const MfaTotpEnableRequestSchema =
    UserReauthenticationRequestSchema.extend({
        method: z
            .enum([EnumMfaMethod.backupCode, EnumMfaMethod.passkey])
            .meta({
                description:
                    'enrolled MFA method that proves the enable while multi-factor authentication is on',
                example: EnumMfaMethod.backupCode,
            })
            .optional(),
        code: z
            .string()
            .trim()
            .min(1)
            .max(32)
            .regex(HelperNumberDigitsRegex, {
                error: () => 'mfa.error.codeRequired',
            })
            .meta({
                description:
                    'digit code from the new authenticator app, at most 32 characters',
                example: '654321',
            }),
    });

/** @public */
export type MfaTotpEnableRequestDto = z.infer<
    typeof MfaTotpEnableRequestSchema
>;
