import { EnumMfaPasskeyDeviceType } from '@generated/prisma-client/client';
import { MfaPasskeyResponseSchema } from '@modules/mfa/dtos/response/mfa.passkey.response.dto';

describe('MfaPasskeyResponseSchema', () => {
    const row = {
        id: 'passkey-one',
        name: 'iPhone',
        deviceType: 'multiDevice',
        backedUp: true,
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        lastUsedAt: null,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = MfaPasskeyResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a last use date', () => {
        const used = {
            ...row,
            lastUsedAt: new Date('2026-03-02T00:00:00.000Z'),
        };

        const result = MfaPasskeyResponseSchema.parse(used);

        expect(result).toEqual(used);
    });

    it('strips the credential, the public key, and the counter', () => {
        const result = MfaPasskeyResponseSchema.parse({
            ...row,
            credentialId: 'credential-one',
            publicKey: 'publicKeyQuartz',
            counter: 3,
            userId: 'user-quartz',
        });

        expect(result).toEqual(row);
    });

    it('rejects a device type outside the enum', () => {
        const result = MfaPasskeyResponseSchema.safeParse({
            ...row,
            deviceType: 'cloud',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['deviceType'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(MfaPasskeyResponseSchema.shape.id.meta()).toEqual({
            description: 'Passkey id',
            example: expect.any(String),
        });
        expect(MfaPasskeyResponseSchema.shape.name.meta()).toEqual({
            description: 'Name the user gave the passkey',
            example: 'iPhone',
        });
        expect(MfaPasskeyResponseSchema.shape.deviceType.meta()).toEqual({
            description:
                'Whether the credential stays on one device or can sync across devices',
            example: EnumMfaPasskeyDeviceType.multiDevice,
        });
        expect(MfaPasskeyResponseSchema.shape.backedUp.meta()).toEqual({
            description: 'Whether the credential is backed up',
            example: true,
        });
        expect(MfaPasskeyResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'When the passkey was registered',
            example: expect.any(Date),
        });
        expect(MfaPasskeyResponseSchema.shape.lastUsedAt.meta()).toEqual({
            description: 'Last time the passkey was used',
            example: expect.any(Date),
        });
    });
});
