import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { MfaBackupCodeRegenerateRequestSchema } from '@modules/mfa/dtos/request/mfa.backup-code-regenerate.request.dto';

describe('MfaBackupCodeRegenerateRequestSchema', () => {
    const payload = {
        password: 'Current-pass1',
        method: EnumMfaMethod.totp,
        code: '654321',
        backupCode: 'ABCD1234EF',
        otp: '123456',
    };

    it('parses the reauthentication fields into exactly the declared fields', () => {
        const result = MfaBackupCodeRegenerateRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('accepts an empty payload', () => {
        const result = MfaBackupCodeRegenerateRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('rejects an empty password', () => {
        const result = MfaBackupCodeRegenerateRequestSchema.safeParse({
            password: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_small' }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = MfaBackupCodeRegenerateRequestSchema.safeParse({
            ...payload,
            challengeToken: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            MfaBackupCodeRegenerateRequestSchema.shape.code.unwrap().meta()
        ).toEqual({
            description:
                'digit code from authenticator app. required if method is "totp", at most 32 characters',
            example: '654321',
        });
        expect(
            MfaBackupCodeRegenerateRequestSchema.shape.backupCode
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'One-time backup code (will be consumed on success), at most 32 characters',
            example: 'ABCD1234EF',
        });
        expect(
            MfaBackupCodeRegenerateRequestSchema.shape.method.unwrap().meta()
        ).toEqual({
            description:
                'MFA method of the reauthentication, required while multi-factor authentication is on',
            example: EnumMfaMethod.totp,
        });
        expect(
            MfaBackupCodeRegenerateRequestSchema.shape.password.unwrap().meta()
        ).toEqual({
            description:
                'current string password, required when the account has one, at most 64 characters',
            example: 'Current-pass1',
        });
        expect(
            MfaBackupCodeRegenerateRequestSchema.shape.passkeyChallengeToken
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'challenge token of the passkey reauthentication options, sent with method passkey, at most 128 characters',
            example: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });
        expect(
            MfaBackupCodeRegenerateRequestSchema.shape.passkeyResponse
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'assertion the browser returned for the passkey reauthentication options, sent with method passkey',
        });
        expect(
            MfaBackupCodeRegenerateRequestSchema.shape.otp.unwrap().meta()
        ).toEqual({
            description:
                'one-time code sent to the account email, required while multi-factor authentication is off, at most 32 characters',
            example: '123456',
        });
    });
});
