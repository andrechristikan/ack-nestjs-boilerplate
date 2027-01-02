import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { UserChangePasswordRequestSchema } from '@modules/user/dtos/request/user.change-password.request.dto';

describe('UserChangePasswordRequestSchema', () => {
    const payload = {
        newPassword: 'abcDE12345@@!',
        password: 'oldPassword1',
        method: EnumMfaMethod.totp,
        code: '654321',
        backupCode: 'ABCD1234EF',
        otp: '123456',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserChangePasswordRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses a payload with no method, code, or backupCode', () => {
        const minimal = {
            newPassword: payload.newPassword,
            password: payload.password,
        };

        const result = UserChangePasswordRequestSchema.parse(minimal);

        expect(result).toEqual(minimal);
    });

    it('accepts a payload without password', () => {
        const result = UserChangePasswordRequestSchema.parse({
            newPassword: payload.newPassword,
        });

        expect(result).toEqual({ newPassword: payload.newPassword });
    });

    it('rejects an empty password', () => {
        const result = UserChangePasswordRequestSchema.safeParse({
            ...payload,
            password: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_small' }),
        ]);
    });

    it('rejects oldPassword as an undeclared key', () => {
        const result = UserChangePasswordRequestSchema.safeParse({
            newPassword: payload.newPassword,
            oldPassword: 'oldPassword1',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts an all-lowercase 8-character newPassword', () => {
        const result = UserChangePasswordRequestSchema.parse({
            ...payload,
            newPassword: 'abcdefgh',
        });

        expect(result.newPassword).toBe('abcdefgh');
    });

    it('accepts a 64-character newPassword', () => {
        const newPassword = 'a'.repeat(64);

        const result = UserChangePasswordRequestSchema.parse({
            ...payload,
            newPassword,
        });

        expect(result.newPassword).toBe(newPassword);
    });

    it('rejects a 7-character newPassword', () => {
        const result = UserChangePasswordRequestSchema.safeParse({
            ...payload,
            newPassword: 'abcdefg',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['newPassword'],
                code: 'too_small',
            }),
        ]);
    });

    it('rejects a 65-character newPassword', () => {
        const result = UserChangePasswordRequestSchema.safeParse({
            ...payload,
            newPassword: 'a'.repeat(65),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['newPassword'], code: 'too_big' }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = UserChangePasswordRequestSchema.safeParse({
            ...payload,
            challengeToken: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            UserChangePasswordRequestSchema.shape.code.unwrap().meta()
        ).toEqual({
            description:
                'digit code from authenticator app. required if method is "totp", at most 32 characters',
            example: '654321',
        });
        expect(
            UserChangePasswordRequestSchema.shape.backupCode.unwrap().meta()
        ).toEqual({
            description:
                'One-time backup code (will be consumed on success), at most 32 characters',
            example: 'ABCD1234EF',
        });
        expect(
            UserChangePasswordRequestSchema.shape.method.unwrap().meta()
        ).toEqual({
            description:
                'MFA method of the reauthentication, required while multi-factor authentication is on',
            example: 'totp',
        });
        expect(
            UserChangePasswordRequestSchema.shape.password.unwrap().meta()
        ).toEqual({
            description:
                'current string password, required when the account has one, at most 64 characters',
            example: 'Current-pass1',
        });
        expect(
            UserChangePasswordRequestSchema.shape.passkeyChallengeToken
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'challenge token of the passkey reauthentication options, sent with method passkey, at most 128 characters',
            example: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });
        expect(
            UserChangePasswordRequestSchema.shape.passkeyResponse
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'assertion the browser returned for the passkey reauthentication options, sent with method passkey',
        });
        expect(
            UserChangePasswordRequestSchema.shape.otp.unwrap().meta()
        ).toEqual({
            description:
                'one-time code sent to the account email, required while multi-factor authentication is off, at most 32 characters',
            example: '123456',
        });
        expect(
            UserChangePasswordRequestSchema.shape.newPassword.meta()
        ).toEqual({
            description:
                "new string password, newPassword can't same with the current password",
            example: expect.any(String),
        });
    });
});
