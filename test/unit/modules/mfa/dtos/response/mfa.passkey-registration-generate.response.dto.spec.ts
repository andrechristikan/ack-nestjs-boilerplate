import { MfaPasskeyRegistrationGenerateResponseSchema } from '@modules/mfa/dtos/response/mfa.passkey-registration-generate.response.dto';

describe('MfaPasskeyRegistrationGenerateResponseSchema', () => {
    const passkeyOptions = {
        challenge: 'challengeQuartz',
        rp: { name: 'Ack', id: 'example.test' },
        user: {
            id: 'userHandleQuartz',
            name: 'quartz@example.test',
            displayName: 'quartz',
        },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
        timeout: 60000,
        attestation: 'none',
        excludeCredentials: [
            {
                id: 'credential-one',
                type: 'public-key',
                transports: ['internal'],
            },
        ],
        authenticatorSelection: {
            residentKey: 'required',
            requireResidentKey: true,
            userVerification: 'required',
        },
        extensions: { credProps: true },
        hints: [],
    };
    const row = {
        challengeToken: 'token-quartz',
        expiresInMs: 300000,
        passkeyOptions,
    };

    it('parses the token, the lifetime, and the options into exactly the declared fields', () => {
        const result = MfaPasskeyRegistrationGenerateResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key of the options', () => {
        const result = MfaPasskeyRegistrationGenerateResponseSchema.parse({
            ...row,
            passkeyOptions: { ...passkeyOptions, secret: 'x' },
        });

        expect(result).toEqual(row);
    });

    it('rejects a row without the challenge of the options', () => {
        const { challenge: _challenge, ...rest } = passkeyOptions;

        const result = MfaPasskeyRegistrationGenerateResponseSchema.safeParse({
            ...row,
            passkeyOptions: rest,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['passkeyOptions', 'challenge'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            MfaPasskeyRegistrationGenerateResponseSchema.shape.challengeToken.meta()
        ).toEqual({
            description:
                'Challenge token to send back with the registration response',
            example: '2b5b8933f0a44a94b3e1a96f8d2e2f21',
        });
        expect(
            MfaPasskeyRegistrationGenerateResponseSchema.shape.expiresInMs.meta()
        ).toEqual({
            description: 'Challenge token TTL in milliseconds',
            example: 300000,
        });
        expect(
            MfaPasskeyRegistrationGenerateResponseSchema.shape.passkeyOptions.meta()
        ).toEqual({
            description:
                'Options to pass to navigator.credentials.create as JSON',
        });
        expect(
            MfaPasskeyRegistrationGenerateResponseSchema.shape.passkeyOptions.shape.challenge.meta()
        ).toEqual({
            description: 'Base64url challenge the authenticator signs',
            example: 'challengeQuartz',
        });

        const options =
            MfaPasskeyRegistrationGenerateResponseSchema.shape.passkeyOptions;
        const credential = options.shape.excludeCredentials.unwrap().element;
        const selection = options.shape.authenticatorSelection.unwrap();
        const params = options.shape.pubKeyCredParams.element;

        expect(options.shape.rp.meta()).toEqual({
            description: 'Relying party the passkey is created for',
        });
        expect(options.shape.rp.shape.id.meta()).toEqual({
            description: 'Relying party id the passkey is bound to',
            example: 'localhost',
        });
        expect(options.shape.rp.shape.name.meta()).toEqual({
            description: 'Relying party name the browser shows',
            example: 'ACKNestJs',
        });
        expect(options.shape.user.meta()).toEqual({
            description: 'Account the passkey is created for',
        });
        expect(options.shape.user.shape.id.meta()).toEqual({
            description: 'Base64url user handle the authenticator stores',
            example: 'userHandleQuartz',
        });
        expect(options.shape.user.shape.name.meta()).toEqual({
            description: 'Username the authenticator shows',
            example: 'quartz',
        });
        expect(options.shape.user.shape.displayName.meta()).toEqual({
            description: 'Display name the authenticator shows',
            example: 'quartz',
        });
        expect(options.shape.pubKeyCredParams.meta()).toEqual({
            description:
                'Key types the application accepts, in order of preference',
        });
        expect(params.shape.alg.meta()).toEqual({
            description: 'COSE algorithm identifier',
            example: -7,
        });
        expect(params.shape.type.meta()).toEqual({
            description: 'Credential type',
            example: 'public-key',
        });
        expect(options.shape.timeout.meta()).toEqual({
            description:
                'Time the browser waits for the authenticator, in milliseconds',
            example: 60000,
        });
        expect(options.shape.attestation.meta()).toEqual({
            description:
                'Attestation the application asks the authenticator for',
            example: 'none',
        });
        expect(options.shape.excludeCredentials.meta()).toEqual({
            description:
                'Passkeys the user already registered, which the authenticator refuses to register again',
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
        expect(options.shape.authenticatorSelection.meta()).toEqual({
            description: 'Requirements the authenticator meets',
        });
        expect(selection.shape.authenticatorAttachment.meta()).toEqual({
            description:
                'Attachment the authenticator has; absent when any is accepted',
            example: 'platform',
        });
        expect(selection.shape.requireResidentKey.meta()).toEqual({
            description:
                'Whether the passkey is discoverable, for browsers that do not read residentKey',
            example: true,
        });
        expect(selection.shape.residentKey.meta()).toEqual({
            description: 'Whether the passkey is discoverable',
            example: 'required',
        });
        expect(selection.shape.userVerification.meta()).toEqual({
            description: 'Whether the authenticator verifies the user',
            example: 'required',
        });
        expect(options.shape.extensions.meta()).toEqual({
            description: 'WebAuthn extensions the browser runs',
        });
        expect(
            options.shape.extensions.unwrap().shape.credProps.meta()
        ).toEqual({
            description:
                'Whether the browser reports if the passkey is discoverable',
            example: true,
        });
        expect(options.shape.hints.meta()).toEqual({
            description: 'Kinds of authenticator the browser offers first',
            example: ['client-device'],
        });
    });
});
