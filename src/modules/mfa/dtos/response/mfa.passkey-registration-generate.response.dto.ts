import { z } from 'zod';

/** @public */
export const MfaPasskeyRegistrationGenerateResponseSchema = z.object({
    challengeToken: z.string().meta({
        description:
            'Challenge token to send back with the registration response',
        example: '2b5b8933f0a44a94b3e1a96f8d2e2f21',
    }),
    expiresInMs: z.number().meta({
        description: 'Challenge token TTL in milliseconds',
        example: 300000,
    }),
    passkeyOptions: z
        .object({
            challenge: z.string().meta({
                description: 'Base64url challenge the authenticator signs',
                example: 'challengeQuartz',
            }),
            rp: z
                .object({
                    id: z.string().exactOptional().meta({
                        description: 'Relying party id the passkey is bound to',
                        example: 'localhost',
                    }),
                    name: z.string().meta({
                        description: 'Relying party name the browser shows',
                        example: 'ACKNestJs',
                    }),
                })
                .meta({
                    description: 'Relying party the passkey is created for',
                }),
            user: z
                .object({
                    id: z.string().meta({
                        description:
                            'Base64url user handle the authenticator stores',
                        example: 'userHandleQuartz',
                    }),
                    name: z.string().meta({
                        description: 'Username the authenticator shows',
                        example: 'quartz',
                    }),
                    displayName: z.string().meta({
                        description: 'Display name the authenticator shows',
                        example: 'quartz',
                    }),
                })
                .meta({
                    description: 'Account the passkey is created for',
                }),
            pubKeyCredParams: z
                .array(
                    z.object({
                        alg: z.number().meta({
                            description: 'COSE algorithm identifier',
                            example: -7,
                        }),
                        type: z.string().meta({
                            description: 'Credential type',
                            example: 'public-key',
                        }),
                    })
                )
                .meta({
                    description:
                        'Key types the application accepts, in order of preference',
                }),
            timeout: z.number().exactOptional().meta({
                description:
                    'Time the browser waits for the authenticator, in milliseconds',
                example: 60000,
            }),
            attestation: z.string().exactOptional().meta({
                description:
                    'Attestation the application asks the authenticator for',
                example: 'none',
            }),
            excludeCredentials: z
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
                        'Passkeys the user already registered, which the authenticator refuses to register again',
                }),
            authenticatorSelection: z
                .object({
                    authenticatorAttachment: z.string().exactOptional().meta({
                        description:
                            'Attachment the authenticator has; absent when any is accepted',
                        example: 'platform',
                    }),
                    requireResidentKey: z.boolean().exactOptional().meta({
                        description:
                            'Whether the passkey is discoverable, for browsers that do not read residentKey',
                        example: true,
                    }),
                    residentKey: z.string().exactOptional().meta({
                        description: 'Whether the passkey is discoverable',
                        example: 'required',
                    }),
                    userVerification: z.string().exactOptional().meta({
                        description:
                            'Whether the authenticator verifies the user',
                        example: 'required',
                    }),
                })
                .exactOptional()
                .meta({
                    description: 'Requirements the authenticator meets',
                }),
            extensions: z
                .object({
                    credProps: z.boolean().exactOptional().meta({
                        description:
                            'Whether the browser reports if the passkey is discoverable',
                        example: true,
                    }),
                })
                .exactOptional()
                .meta({
                    description: 'WebAuthn extensions the browser runs',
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
        .meta({
            description:
                'Options to pass to navigator.credentials.create as JSON',
        }),
});

/** @public */
export type MfaPasskeyRegistrationGenerateResponseDto = z.infer<
    typeof MfaPasskeyRegistrationGenerateResponseSchema
>;
