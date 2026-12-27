import { MfaPasskeyRegistrationResponseSchema } from '@modules/mfa/validations/mfa.passkey-registration-response.validation';

describe('MfaPasskeyRegistrationResponseSchema', () => {
    const base = {
        id: 'AbC_-123',
        rawId: 'AbC_-123',
        response: {
            clientDataJSON: 'clientDataQuartz',
            attestationObject: 'attestationQuartz',
        },
        clientExtensionResults: {},
        type: 'public-key',
    };
    const optionalResponse = {
        authenticatorData: 'authenticatorDataQuartz',
        publicKey: 'MFkwEwYHKoZIzj0CAQ',
        publicKeyAlgorithm: -7,
        transports: ['internal', 'hybrid'],
    };

    it('parses a registration response without the optional fields', () => {
        const result = MfaPasskeyRegistrationResponseSchema.parse(base);

        expect(result).toEqual(base);
    });

    it('parses a registration response with the optional response fields and the attachment', () => {
        const full = {
            ...base,
            authenticatorAttachment: 'platform',
            response: { ...base.response, ...optionalResponse },
        };

        const result = MfaPasskeyRegistrationResponseSchema.parse(full);

        expect(result).toEqual(full);
    });

    it('rejects an undeclared top-level key', () => {
        const result = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            extra: 'value',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('rejects an undeclared response key', () => {
        const result = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            response: { ...base.response, signature: 'AbC' },
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['response'],
                code: 'unrecognized_keys',
            }),
        ]);
    });

    it('accepts an id of 1364 characters and rejects one of 1365', () => {
        const accepted = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            id: 'a'.repeat(1364),
        });
        const rejected = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            id: 'a'.repeat(1365),
        });

        expect(accepted.success).toBe(true);
        expect(rejected.error?.issues).toEqual([
            expect.objectContaining({ path: ['id'], code: 'too_big' }),
        ]);
    });

    it('rejects an id holding a character outside base64url', () => {
        const result = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            id: 'ab+c',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['id'], code: 'invalid_format' }),
        ]);
    });

    it('rejects an assertion-shaped response with no attestationObject', () => {
        const result = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            response: {
                clientDataJSON: 'AbC',
                authenticatorData: 'AbC',
                signature: 'AbC',
            },
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['response', 'attestationObject'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['response'],
                code: 'unrecognized_keys',
            }),
        ]);
    });

    it('rejects a transport outside the known members', () => {
        const result = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            response: { ...base.response, transports: ['carrier-pigeon'] },
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['response', 'transports', 0],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a type other than public-key', () => {
        const result = MfaPasskeyRegistrationResponseSchema.safeParse({
            ...base,
            type: 'password',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['type'], code: 'invalid_value' }),
        ]);
    });

    it('strips an unknown key inside clientExtensionResults', () => {
        const result = MfaPasskeyRegistrationResponseSchema.parse({
            ...base,
            clientExtensionResults: { credProps: { rk: true }, unknown: 1 },
        });

        expect(result.clientExtensionResults).toEqual({});
    });

    it('declares the description and example of every field', () => {
        expect(MfaPasskeyRegistrationResponseSchema.shape.id.meta()).toEqual({
            description:
                'Base64url credential id of the new passkey, at most 1364 characters',
            example: 'AbC_-123',
        });
        expect(MfaPasskeyRegistrationResponseSchema.shape.rawId.meta()).toEqual(
            {
                description:
                    'Base64url raw credential id of the new passkey, at most 1364 characters',
                example: 'AbC_-123',
            }
        );
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.response.meta()
        ).toEqual({
            description: 'Attestation response of the authenticator',
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.response.shape.clientDataJSON.meta()
        ).toEqual({
            description:
                'Base64url client data of the registration ceremony, at most 4096 characters',
            example: 'clientDataQuartz',
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.response.shape.attestationObject.meta()
        ).toEqual({
            description:
                'Base64url attestation object of the authenticator, at most 16384 characters',
            example: 'attestationQuartz',
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.response.shape.authenticatorData
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'Base64url authenticator data, at most 4096 characters',
            example: 'authenticatorDataQuartz',
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.response.shape.publicKey
                .unwrap()
                .meta()
        ).toEqual({
            description:
                'Base64url public key of the credential, at most 2048 characters',
            example: 'MFkwEwYHKoZIzj0CAQ',
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.response.shape.publicKeyAlgorithm
                .unwrap()
                .meta()
        ).toEqual({
            description: 'COSE algorithm identifier of the public key',
            example: -7,
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.response.shape.transports
                .unwrap()
                .meta()
        ).toEqual({
            description: 'Transports the authenticator reports, at most 7',
            example: ['internal', 'hybrid'],
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.authenticatorAttachment
                .unwrap()
                .meta()
        ).toEqual({
            description: 'Attachment of the authenticator',
            example: 'platform',
        });
        expect(MfaPasskeyRegistrationResponseSchema.shape.type.meta()).toEqual({
            description: 'Credential type',
            example: 'public-key',
        });
        expect(
            MfaPasskeyRegistrationResponseSchema.shape.clientExtensionResults.meta()
        ).toEqual({
            description:
                'Client extension results; every key is dropped, none is read',
            example: {},
        });
    });
});
