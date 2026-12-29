import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { UserReauthenticationRequestSchema } from '@modules/user/dtos/request/user.reauthentication.request.dto';

describe('UserReauthenticationRequestSchema', () => {
    const payload = {
        password: 'Current-pass1',
        method: EnumMfaMethod.totp,
        code: '654321',
        backupCode: 'ABCD1234EF',
        passkeyChallengeToken: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        passkeyResponse: {
            id: 'AbC_-123',
            rawId: 'AbC_-123',
            response: {
                clientDataJSON: 'clientDataQuartz',
                authenticatorData: 'authenticatorDataQuartz',
                signature: 'signatureQuartz',
            },
            clientExtensionResults: {},
            type: 'public-key',
        },
        otp: '123456',
    };

    it('parses the reauthentication fields into exactly the declared fields', () => {
        const result = UserReauthenticationRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('accepts an empty payload', () => {
        const result = UserReauthenticationRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('trims the otp', () => {
        const result = UserReauthenticationRequestSchema.parse({
            ...payload,
            otp: `  ${payload.otp}  `,
        });

        expect(result).toEqual(payload);
    });

    it('rejects a blank otp', () => {
        const result = UserReauthenticationRequestSchema.safeParse({
            ...payload,
            otp: '   ',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['otp'], code: 'too_small' }),
        ]);
    });

    it('rejects an empty password', () => {
        const result = UserReauthenticationRequestSchema.safeParse({
            password: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_small' }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = UserReauthenticationRequestSchema.safeParse({
            ...payload,
            challengeToken: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts a password of 64 characters and rejects one of 65', () => {
        expect(() =>
            UserReauthenticationRequestSchema.parse({
                ...payload,
                password: 'a'.repeat(64),
            })
        ).not.toThrow();
        const result = UserReauthenticationRequestSchema.safeParse({
            ...payload,
            password: 'a'.repeat(65),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_big' }),
        ]);
    });

    it('accepts a otp of 32 characters and rejects one of 33', () => {
        expect(() =>
            UserReauthenticationRequestSchema.parse({
                ...payload,
                otp: '1'.repeat(32),
            })
        ).not.toThrow();
        const result = UserReauthenticationRequestSchema.safeParse({
            ...payload,
            otp: '1'.repeat(33),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['otp'], code: 'too_big' }),
        ]);
    });

    it('accepts a passkeyChallengeToken of 128 characters and rejects an empty one and one of 129', () => {
        expect(
            UserReauthenticationRequestSchema.safeParse({
                ...payload,
                passkeyChallengeToken: 'a'.repeat(128),
            }).success
        ).toBe(true);
        expect(
            UserReauthenticationRequestSchema.safeParse({
                ...payload,
                passkeyChallengeToken: '',
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['passkeyChallengeToken'],
                code: 'too_small',
            }),
        ]);
        expect(
            UserReauthenticationRequestSchema.safeParse({
                ...payload,
                passkeyChallengeToken: 'a'.repeat(129),
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['passkeyChallengeToken'],
                code: 'too_big',
            }),
        ]);
    });

    it('rejects a passkeyResponse that is not an assertion', () => {
        const result = UserReauthenticationRequestSchema.safeParse({
            ...payload,
            passkeyResponse: {
                ...payload.passkeyResponse,
                response: { clientDataJSON: 'AbC', attestationObject: 'AbC' },
            },
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['passkeyResponse', 'response', 'authenticatorData'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['passkeyResponse', 'response', 'signature'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['passkeyResponse', 'response'],
                code: 'unrecognized_keys',
            }),
        ]);
    });

    it('accepts the totp, backupCode, and passkey methods and rejects the email method', () => {
        expect(
            UserReauthenticationRequestSchema.safeParse({
                method: EnumMfaMethod.totp,
            }).success
        ).toBe(true);
        expect(
            UserReauthenticationRequestSchema.safeParse({
                method: EnumMfaMethod.backupCode,
            }).success
        ).toBe(true);
        expect(
            UserReauthenticationRequestSchema.safeParse({
                method: EnumMfaMethod.passkey,
            }).success
        ).toBe(true);
        expect(
            UserReauthenticationRequestSchema.safeParse({
                method: 'email',
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['method'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            UserReauthenticationRequestSchema.shape.code.unwrap().meta()
        ).toEqual({
            description:
                'digit code from authenticator app. required if method is "totp", at most 32 characters',
            example: '654321',
        });
        expect(
            UserReauthenticationRequestSchema.shape.backupCode.unwrap().meta()
        ).toEqual({
            description:
                'One-time backup code (will be consumed on success), at most 32 characters',
            example: 'ABCD1234EF',
        });
        expect(
            UserReauthenticationRequestSchema.shape.method.unwrap().meta()
        ).toEqual({
            description:
                'MFA method of the reauthentication, required while multi-factor authentication is on',
            example: 'totp',
        });
        expect(
            UserReauthenticationRequestSchema.shape.password.unwrap().meta()
        ).toEqual({
            description:
                'current string password, required when the account has one, at most 64 characters',
            example: 'Current-pass1',
        });
        expect(
            UserReauthenticationRequestSchema.shape.passkeyChallengeToken
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'challenge token of the passkey reauthentication options, sent with method passkey, at most 128 characters',
            example: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });
        expect(
            UserReauthenticationRequestSchema.shape.passkeyResponse
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'assertion the browser returned for the passkey reauthentication options, sent with method passkey',
        });
        expect(
            UserReauthenticationRequestSchema.shape.otp.unwrap().meta()
        ).toEqual({
            description:
                'one-time code sent to the account email, required while multi-factor authentication is off, at most 32 characters',
            example: '123456',
        });
    });
});
