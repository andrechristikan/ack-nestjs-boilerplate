import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { UserLoginMfaResponseSchema } from '@modules/user/dtos/response/user.login-mfa.response.dto';

describe('UserLoginMfaResponseSchema', () => {
    const row = {
        challengeToken: '2b5b8933f0a44a94b3e1a96f8d2e2f21',
        expiresInMs: 300000,
        methods: [EnumMfaMethod.totp, EnumMfaMethod.backupCode],
        passkeyOptions: null,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = UserLoginMfaResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses the passkey options of a user with a passkey', () => {
        const withPasskey = {
            ...row,
            methods: [EnumMfaMethod.passkey],
            passkeyOptions: {
                challenge: 'challengeQuartz',
                rpId: 'example.test',
                allowCredentials: [
                    {
                        id: 'credential-one',
                        type: 'public-key',
                        transports: ['internal'],
                    },
                ],
                userVerification: 'required',
            },
        };

        const result = UserLoginMfaResponseSchema.parse(withPasskey);

        expect(result).toEqual(withPasskey);
    });

    it('rejects a method outside the enum', () => {
        const result = UserLoginMfaResponseSchema.safeParse({
            ...row,
            methods: ['sms'],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['methods', 0],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a row with no passkeyOptions key', () => {
        const result = UserLoginMfaResponseSchema.safeParse({
            challengeToken: row.challengeToken,
            expiresInMs: row.expiresInMs,
            methods: row.methods,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['passkeyOptions'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('strips an undeclared key', () => {
        const result = UserLoginMfaResponseSchema.parse({
            ...row,
            secret: 'JBSWY3DPEHPK3PXP',
            backupCodesRemaining: 8,
        });

        expect(result).toEqual(row);
    });

    it('rejects a row without a challenge token', () => {
        const result = UserLoginMfaResponseSchema.safeParse({
            expiresInMs: 300000,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['challengeToken'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['methods'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['passkeyOptions'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(UserLoginMfaResponseSchema.shape.challengeToken.meta()).toEqual({
            description:
                'Challenge token to be used for completing the MFA login',
            example: '2b5b8933f0a44a94b3e1a96f8d2e2f21',
        });
        expect(UserLoginMfaResponseSchema.shape.expiresInMs.meta()).toEqual({
            description: 'Challenge token TTL in milliseconds',
            example: 300000,
        });
        expect(UserLoginMfaResponseSchema.shape.methods.meta()).toEqual({
            description: 'Methods the user can finish the login with',
            example: ['totp', 'backupCode'],
        });
        expect(UserLoginMfaResponseSchema.shape.passkeyOptions.meta()).toEqual({
            description:
                'Options to pass to navigator.credentials.get as JSON; null when the user owns no passkey',
        });
        expect(
            UserLoginMfaResponseSchema.shape.passkeyOptions
                .unwrap()
                .shape.challenge.meta()
        ).toEqual({
            description: 'Base64url challenge the authenticator signs',
            example: 'challengeQuartz',
        });

        const options =
            UserLoginMfaResponseSchema.shape.passkeyOptions.unwrap();
        const credential = options.shape.allowCredentials.unwrap().element;

        expect(options.shape.timeout.meta()).toEqual({
            description:
                'Time the browser waits for the authenticator, in milliseconds',
            example: 60000,
        });
        expect(options.shape.rpId.meta()).toEqual({
            description: 'Relying party id the passkey is bound to',
            example: 'localhost',
        });
        expect(options.shape.allowCredentials.meta()).toEqual({
            description:
                'Passkeys the authenticator may use; empty when it offers its discoverable passkeys',
        });
        expect(credential.shape.id.meta()).toEqual({
            description: 'Base64url credential id of the passkey',
            example: 'credentialQuartz',
        });
        expect(credential.shape.type.meta()).toEqual({
            description: 'Credential type',
            example: 'public-key',
        });
        expect(credential.shape.transports.meta()).toEqual({
            description:
                'Transports the browser can reach the authenticator through',
            example: ['internal', 'hybrid'],
        });
        expect(options.shape.userVerification.meta()).toEqual({
            description: 'Whether the authenticator verifies the user',
            example: 'required',
        });
        expect(options.shape.hints.meta()).toEqual({
            description: 'Kinds of authenticator the browser offers first',
            example: ['client-device'],
        });
    });
});
