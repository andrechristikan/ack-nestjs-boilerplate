import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { MfaTotpEnableRequestSchema } from '@modules/mfa/dtos/request/mfa.totp-enable.request.dto';

describe('MfaTotpEnableRequestSchema', () => {
    const payload = { code: '654321', password: 'Current-pass1' };

    it('parses a payload into exactly the declared fields', () => {
        const result = MfaTotpEnableRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses the password and email code beside the code', () => {
        const full = { ...payload, otp: '123456' };

        const result = MfaTotpEnableRequestSchema.parse(full);

        expect(result).toEqual(full);
    });

    it('rejects a payload without the code of the new authenticator', () => {
        const result = MfaTotpEnableRequestSchema.safeParse({
            password: 'Current-pass1',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'invalid_type' }),
        ]);
    });

    it('rejects a code with a non-digit character', () => {
        const result = MfaTotpEnableRequestSchema.safeParse({
            ...payload,
            code: 'abc123',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'invalid_format' }),
        ]);
    });

    it('trims the code', () => {
        const result = MfaTotpEnableRequestSchema.parse({
            ...payload,
            code: `  ${payload.code}  `,
        });

        expect(result).toEqual(payload);
    });

    it('rejects a blank code', () => {
        const result = MfaTotpEnableRequestSchema.safeParse({
            ...payload,
            code: '   ',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'too_small' }),
            expect.objectContaining({
                path: ['code'],
                code: 'invalid_format',
                message: 'mfa.error.codeRequired',
            }),
        ]);
    });

    it('accepts a payload without password', () => {
        const result = MfaTotpEnableRequestSchema.parse({
            code: '654321',
        });

        expect(result).toEqual({ code: '654321' });
    });

    it('rejects an empty current password', () => {
        const result = MfaTotpEnableRequestSchema.safeParse({
            ...payload,
            password: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_small' }),
        ]);
    });

    it('keeps an optional backup code', () => {
        const result = MfaTotpEnableRequestSchema.parse({
            ...payload,
            backupCode: 'ABCD1234EF',
        });

        expect(result).toMatchObject({ backupCode: 'ABCD1234EF' });
    });

    it('accepts the backupCode and passkey methods and rejects the totp method', () => {
        expect(
            MfaTotpEnableRequestSchema.safeParse({
                ...payload,
                method: EnumMfaMethod.backupCode,
            }).success
        ).toBe(true);
        expect(
            MfaTotpEnableRequestSchema.safeParse({
                ...payload,
                method: EnumMfaMethod.passkey,
            }).success
        ).toBe(true);
        expect(
            MfaTotpEnableRequestSchema.safeParse({
                ...payload,
                method: EnumMfaMethod.totp,
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['method'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = MfaTotpEnableRequestSchema.safeParse({
            ...payload,
            username: 'johnSmith123',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts a code of 32 characters and rejects one of 33', () => {
        expect(() =>
            MfaTotpEnableRequestSchema.parse({
                ...payload,
                code: '1'.repeat(32),
            })
        ).not.toThrow();
        const result = MfaTotpEnableRequestSchema.safeParse({
            ...payload,
            code: '1'.repeat(33),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'too_big' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(MfaTotpEnableRequestSchema.shape.code.meta()).toEqual({
            description:
                'digit code from the new authenticator app, at most 32 characters',
            example: '654321',
        });
        expect(
            MfaTotpEnableRequestSchema.shape.backupCode.unwrap().meta()
        ).toEqual({
            description:
                'One-time backup code (will be consumed on success), at most 32 characters',
            example: 'ABCD1234EF',
        });
        expect(MfaTotpEnableRequestSchema.shape.method.unwrap().meta()).toEqual(
            {
                description:
                    'enrolled MFA method that proves the enable while multi-factor authentication is on',
                example: EnumMfaMethod.backupCode,
            }
        );
        expect(
            MfaTotpEnableRequestSchema.shape.password.unwrap().meta()
        ).toEqual({
            description:
                'current string password, required when the account has one, at most 64 characters',
            example: 'Current-pass1',
        });
        expect(
            MfaTotpEnableRequestSchema.shape.passkeyChallengeToken
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'challenge token of the passkey reauthentication options, sent with method passkey, at most 128 characters',
            example: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });
        expect(
            MfaTotpEnableRequestSchema.shape.passkeyResponse.unwrap().meta()
        ).toEqual({
            description:
                'assertion the browser returned for the passkey reauthentication options, sent with method passkey',
        });
        expect(MfaTotpEnableRequestSchema.shape.otp.unwrap().meta()).toEqual({
            description:
                'one-time code sent to the account email, required while multi-factor authentication is off, at most 32 characters',
            example: '123456',
        });
    });
});
