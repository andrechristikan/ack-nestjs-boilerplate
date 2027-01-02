import { AuthSocialGoogleRequestSchema } from '@modules/auth/dtos/request/auth.social-google.request.dto';

describe('AuthSocialGoogleRequestSchema', () => {
    const payload = {
        code: 'code-jane',
        redirectUri: 'https://app.example.com/auth/google/callback',
        codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        nonce: 'plain-nonce',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AuthSocialGoogleRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('accepts a verifier of 43 and of 128 unreserved characters', () => {
        const shortest = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            codeVerifier: 'a'.repeat(43),
        });
        const longest = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            codeVerifier: 'a-._~Z9'.repeat(18).slice(0, 128),
        });

        expect(shortest.success).toBe(true);
        expect(longest.success).toBe(true);
    });

    it('rejects an empty code', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            code: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'too_small' }),
        ]);
    });

    it('rejects a code longer than 255 characters', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            code: 'a'.repeat(256),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'too_big' }),
        ]);
    });

    it('rejects a redirect URI that is no URL', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            redirectUri: 'not-a-url',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['redirectUri'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects a verifier of 42 characters', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            codeVerifier: 'a'.repeat(42),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['codeVerifier'],
                code: 'too_small',
            }),
        ]);
    });

    it('rejects a verifier of 129 characters', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            codeVerifier: 'a'.repeat(129),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['codeVerifier'],
                code: 'too_big',
            }),
        ]);
    });

    it('rejects a verifier holding a character outside the unreserved set', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            codeVerifier: `${'a'.repeat(42)}+`,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['codeVerifier'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects an empty nonce', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            nonce: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['nonce'], code: 'too_small' }),
        ]);
    });

    it('rejects a nonce longer than 128 characters', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            nonce: 'a'.repeat(129),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['nonce'], code: 'too_big' }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = AuthSocialGoogleRequestSchema.safeParse({
            ...payload,
            email: 'jane@example.com',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(AuthSocialGoogleRequestSchema.shape.code.meta()).toEqual({
            description:
                'Authorization code Google returned to the redirect URI',
            example: '4/0AanRRrtJ3kQw8xLmZ2v7N',
        });
        expect(AuthSocialGoogleRequestSchema.shape.redirectUri.meta()).toEqual({
            description:
                'Redirect URI of the authorize request, one registered on the Google OAuth web client',
            example: 'https://app.example.com/auth/google/callback',
        });
        expect(AuthSocialGoogleRequestSchema.shape.codeVerifier.meta()).toEqual(
            {
                description:
                    'PKCE code verifier whose S256 challenge the authorize request carried',
                example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
            }
        );
        expect(AuthSocialGoogleRequestSchema.shape.nonce.meta()).toEqual({
            description:
                'Nonce from the social nonce route, sent to Google as the nonce of the authorize request',
            example: 'qG3vN8xLk2mZpW9tYc4RfH7bJd5sAe1u',
        });
    });
});
