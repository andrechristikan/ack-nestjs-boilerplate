import { MfaPasskeyRegisterResponseSchema } from '@modules/mfa/dtos/response/mfa.passkey-register.response.dto';

describe('MfaPasskeyRegisterResponseSchema', () => {
    const passkey = {
        id: 'passkey-one',
        name: 'iPhone',
        deviceType: 'multiDevice',
        backedUp: true,
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        lastUsedAt: null,
    };

    it('parses the passkey with the backup codes', () => {
        const row = { passkey, backupCodes: ['ABCD1234EF'] };

        const result = MfaPasskeyRegisterResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses null backup codes', () => {
        const row = { passkey, backupCodes: null };

        const result = MfaPasskeyRegisterResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('rejects a row without the passkey', () => {
        const result = MfaPasskeyRegisterResponseSchema.safeParse({
            backupCodes: null,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['passkey'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            MfaPasskeyRegisterResponseSchema.shape.backupCodes.meta()
        ).toEqual({
            description:
                'List of newly generated backup codes, null when the account already holds backup codes. Each code can be used once.',
            example: ['ABCD1234EF', 'ZXCV5678GH'],
        });
        expect(MfaPasskeyRegisterResponseSchema.shape.passkey.meta()).toEqual({
            description: 'The registered passkey',
        });
    });
});
