import { z } from 'zod';
import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';

/** @public */
export const UserLoginMfaResponseSchema = z.object({
    challengeToken: z.string().meta({
        description: 'Challenge token to be used for completing the MFA login',
        example: '2b5b8933f0a44a94b3e1a96f8d2e2f21',
    }),
    expiresInMs: z.number().meta({
        description: 'Challenge token TTL in milliseconds',
        example: 300000,
    }),
    methods: z.array(z.enum(EnumMfaMethod)).meta({
        description: 'Methods the user can finish the login with',
        example: [EnumMfaMethod.totp, EnumMfaMethod.backupCode],
    }),
    passkeyOptions: z
        .object({
            challenge: z.string().meta({
                description: 'Base64url challenge the authenticator signs',
                example: 'challengeQuartz',
            }),
            timeout: z.number().exactOptional().meta({
                description:
                    'Time the browser waits for the authenticator, in milliseconds',
                example: 60000,
            }),
            rpId: z.string().exactOptional().meta({
                description: 'Relying party id the passkey is bound to',
                example: 'localhost',
            }),
            allowCredentials: z
                .array(
                    z.object({
                        id: z.string().meta({
                            description:
                                'Base64url credential id of the passkey',
                            example: 'credentialQuartz',
                        }),
                        type: z.string().meta({
                            description: 'Credential type',
                            example: 'public-key',
                        }),
                        transports: z
                            .array(z.string())
                            .exactOptional()
                            .meta({
                                description:
                                    'Transports the browser can reach the authenticator through',
                                example: ['internal', 'hybrid'],
                            }),
                    })
                )
                .exactOptional()
                .meta({
                    description:
                        'Passkeys the authenticator may use; empty when it offers its discoverable passkeys',
                }),
            userVerification: z.string().exactOptional().meta({
                description: 'Whether the authenticator verifies the user',
                example: 'required',
            }),
            hints: z
                .array(z.string())
                .exactOptional()
                .meta({
                    description:
                        'Kinds of authenticator the browser offers first',
                    example: ['client-device'],
                }),
        })
        .nullable()
        .meta({
            description:
                'Options to pass to navigator.credentials.get as JSON; null when the user owns no passkey',
        }),
});

/** @public */
export type UserLoginMfaResponseDto = z.infer<
    typeof UserLoginMfaResponseSchema
>;
