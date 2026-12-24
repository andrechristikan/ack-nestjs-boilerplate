import { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import { MfaPasskeyRegisterRequestSchema } from '@modules/mfa/dtos/request/mfa.passkey-register.request.dto';

describe('MfaPasskeyRegisterRequestSchema', () => {
    const registrationResponse = {
        id: 'AbC_-123',
        rawId: 'AbC_-123',
        response: {
            clientDataJSON: 'clientDataQuartz',
            attestationObject: 'attestationQuartz',
        },
        clientExtensionResults: {},
        type: 'public-key',
    };
    const payload = {
        challengeToken: 'token-quartz',
        name: 'iphone',
        registrationResponse,
        passkeyChallengeToken: 'reauthentication-token-quartz',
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
        password: 'Current-pass1',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = MfaPasskeyRegisterRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('trims and lower-cases the name', () => {
        const result = MfaPasskeyRegisterRequestSchema.parse({
            ...payload,
            name: '  My iPhone  ',
        });

        expect(result.name).toBe('my iphone');
    });

    it('rejects an attestation-shaped passkeyResponse', () => {
        const result = MfaPasskeyRegisterRequestSchema.safeParse({
            ...payload,
            passkeyResponse: registrationResponse,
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

    it.each([['challengeToken'], ['name'], ['registrationResponse']])(
        'rejects a payload without %s',
        key => {
            const { [key]: _omitted, ...rest } = payload as Record<
                string,
                unknown
            >;

            const result = MfaPasskeyRegisterRequestSchema.safeParse(rest);

            expect(result.error?.issues).toEqual([
                expect.objectContaining({ path: [key], code: 'invalid_type' }),
            ]);
        }
    );

    it('rejects an assertion-shaped registrationResponse with no attestationObject', () => {
        const result = MfaPasskeyRegisterRequestSchema.safeParse({
            ...payload,
            registrationResponse: {
                ...registrationResponse,
                response: {
                    clientDataJSON: 'AbC',
                    authenticatorData: 'AbC',
                    signature: 'AbC',
                },
            },
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['registrationResponse', 'response', 'attestationObject'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['registrationResponse', 'response'],
                code: 'unrecognized_keys',
            }),
        ]);
    });

    it('accepts a name of 50 characters and rejects an empty one and one of 51', () => {
        expect(
            MfaPasskeyRegisterRequestSchema.safeParse({
                ...payload,
                name: 'a'.repeat(50),
            }).success
        ).toBe(true);
        expect(
            MfaPasskeyRegisterRequestSchema.safeParse({ ...payload, name: '' })
                .error?.issues
        ).toEqual([
            expect.objectContaining({ path: ['name'], code: 'too_small' }),
        ]);
        expect(
            MfaPasskeyRegisterRequestSchema.safeParse({
                ...payload,
                name: 'a'.repeat(51),
            }).error?.issues
        ).toEqual([
            expect.objectContaining({ path: ['name'], code: 'too_big' }),
        ]);
    });

    it('rejects a challengeToken of 129 characters', () => {
        const result = MfaPasskeyRegisterRequestSchema.safeParse({
            ...payload,
            challengeToken: 'a'.repeat(129),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['challengeToken'],
                code: 'too_big',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = MfaPasskeyRegisterRequestSchema.safeParse({
            ...payload,
            username: 'johnSmith123',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            MfaPasskeyRegisterRequestSchema.shape.code.unwrap().meta()
        ).toEqual({
            description:
                'digit code from authenticator app. required if method is "totp", at most 32 characters',
            example: '654321',
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.backupCode.unwrap().meta()
        ).toEqual({
            description:
                'One-time backup code (will be consumed on success), at most 32 characters',
            example: 'ABCD1234EF',
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.method.unwrap().meta()
        ).toEqual({
            description:
                'MFA method of the reauthentication, required while multi-factor authentication is on',
            example: EnumMfaMethod.totp,
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.password.unwrap().meta()
        ).toEqual({
            description:
                'current string password, required when the account has one, at most 64 characters',
            example: 'Current-pass1',
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.passkeyChallengeToken
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'challenge token of the passkey reauthentication options, sent with method passkey, at most 128 characters',
            example: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.passkeyResponse
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'assertion the browser returned for the passkey reauthentication options, sent with method passkey',
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.otp.unwrap().meta()
        ).toEqual({
            description:
                'one-time code sent to the account email, required while multi-factor authentication is off, at most 32 characters',
            example: '123456',
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.challengeToken.meta()
        ).toEqual({
            description:
                'Challenge token of the passkey registration options, at most 128 characters',
            example: 'c07c5f0d6d0c4c6db1f6a6d38f5ce8fa',
        });
        expect(MfaPasskeyRegisterRequestSchema.shape.name.meta()).toEqual({
            description: 'Name of the passkey, at most 50 characters',
            example: 'iphone',
        });
        expect(
            MfaPasskeyRegisterRequestSchema.shape.registrationResponse.meta()
        ).toEqual({
            description:
                'Attestation the authenticator made for the registration options',
        });
    });
});
