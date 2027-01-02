import { AuthSocialGithubRequestSchema } from '@modules/auth/dtos/request/auth.social-github.request.dto';

describe('AuthSocialGithubRequestSchema', () => {
    const payload = {
        code: 'code-jane',
        redirectUri: 'https://app.example.com/auth/github/callback',
        codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        nonce: 'plain-nonce',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AuthSocialGithubRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('accepts a verifier of 43 and of 128 unreserved characters', () => {
        const shortest = AuthSocialGithubRequestSchema.safeParse({
            ...payload,
            codeVerifier: 'a'.repeat(43),
        });
        const longest = AuthSocialGithubRequestSchema.safeParse({
            ...payload,
            codeVerifier: 'a-._~Z9'.repeat(18).slice(0, 128),
        });

        expect(shortest.success).toBe(true);
        expect(longest.success).toBe(true);
    });

    it('rejects an empty code', () => {
        const result = AuthSocialGithubRequestSchema.safeParse({
            ...payload,
            code: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'too_small' }),
        ]);
    });

    it('rejects a code longer than 255 characters', () => {
        const result = AuthSocialGithubRequestSchema.safeParse({
            ...payload,
            code: 'a'.repeat(256),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'too_big' }),
        ]);
    });

    it('rejects a redirect URI that is no URL', () => {
        const result = AuthSocialGithubRequestSchema.safeParse({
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
        const result = AuthSocialGithubRequestSchema.safeParse({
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
        const result = AuthSocialGithubRequestSchema.safeParse({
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
        const result = AuthSocialGithubRequestSchema.safeParse({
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
        const result = AuthSocialGithubRequestSchema.safeParse({
            ...payload,
            nonce: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['nonce'], code: 'too_small' }),
        ]);
    });

    it('rejects a nonce longer than 128 characters', () => {
        const result = AuthSocialGithubRequestSchema.safeParse({
            ...payload,
            nonce: 'a'.repeat(129),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['nonce'], code: 'too_big' }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = AuthSocialGithubRequestSchema.safeParse({
            ...payload,
            email: 'jane@example.com',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(AuthSocialGithubRequestSchema.shape.code.meta()).toEqual({
            description:
                'Authorization code GitHub returned to the redirect URI',
            example: 'b8f3c1d2e4a5f6071829',
        });
        expect(AuthSocialGithubRequestSchema.shape.redirectUri.meta()).toEqual({
            description:
                'Redirect URI of the authorize request, the one registered on the GitHub OAuth app',
            example: 'https://app.example.com/auth/github/callback',
        });
        expect(AuthSocialGithubRequestSchema.shape.codeVerifier.meta()).toEqual(
            {
                description:
                    'PKCE code verifier whose S256 challenge the authorize request carried',
                example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
            }
        );
        expect(AuthSocialGithubRequestSchema.shape.nonce.meta()).toEqual({
            description:
                'Nonce from the social nonce route, sent to GitHub as the OAuth state',
            example: 'qG3vN8xLk2mZpW9tYc4RfH7bJd5sAe1u',
        });
    });
});
