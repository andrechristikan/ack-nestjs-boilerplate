import { MfaPasskeyReauthenticationGenerateResponseSchema } from '@modules/mfa/dtos/response/mfa.passkey-reauthentication-generate.response.dto';

describe('MfaPasskeyReauthenticationGenerateResponseSchema', () => {
    const passkeyOptions = {
        challenge: 'challengeQuartz',
        timeout: 60000,
        rpId: 'example.test',
        allowCredentials: [
            {
                id: 'credential-one',
                type: 'public-key',
                transports: ['internal'],
            },
        ],
        userVerification: 'required',
        hints: [],
    };
    const row = {
        challengeToken: 'token-quartz',
        expiresInMs: 300000,
        passkeyOptions,
    };

    it('parses the token, the lifetime, and the options into exactly the declared fields', () => {
        const result =
            MfaPasskeyReauthenticationGenerateResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key of the options', () => {
        const result = MfaPasskeyReauthenticationGenerateResponseSchema.parse({
            ...row,
            passkeyOptions: { ...passkeyOptions, secret: 'x' },
        });

        expect(result).toEqual(row);
    });

    it('rejects a row without the challenge of the options', () => {
        const { challenge: _challenge, ...rest } = passkeyOptions;

        const result =
            MfaPasskeyReauthenticationGenerateResponseSchema.safeParse({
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

    it('rejects null options', () => {
        const result =
            MfaPasskeyReauthenticationGenerateResponseSchema.safeParse({
                ...row,
                passkeyOptions: null,
            });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['passkeyOptions'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            MfaPasskeyReauthenticationGenerateResponseSchema.shape.challengeToken.meta()
        ).toEqual({
            description:
                'Challenge token to send back as passkeyChallengeToken with the assertion',
            example: '2b5b8933f0a44a94b3e1a96f8d2e2f21',
        });
        expect(
            MfaPasskeyReauthenticationGenerateResponseSchema.shape.expiresInMs.meta()
        ).toEqual({
            description: 'Challenge token TTL in milliseconds',
            example: 300000,
        });
        expect(
            MfaPasskeyReauthenticationGenerateResponseSchema.shape.passkeyOptions.meta()
        ).toEqual({
            description:
                'Options to pass to navigator.credentials.get as JSON; allowCredentials lists the passkeys of the caller',
        });
    });
});
