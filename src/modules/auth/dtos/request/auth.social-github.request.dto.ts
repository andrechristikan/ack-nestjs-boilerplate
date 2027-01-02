import { z } from 'zod';
import { AuthSocialCodeVerifierRegex } from '@modules/auth/constants/auth.constant';

/** @public */
export const AuthSocialGithubRequestSchema = z.strictObject({
    code: z.string().min(1).max(255).meta({
        description: 'Authorization code GitHub returned to the redirect URI',
        example: 'b8f3c1d2e4a5f6071829',
    }),
    redirectUri: z.url().max(2048).meta({
        description:
            'Redirect URI of the authorize request, the one registered on the GitHub OAuth app',
        example: 'https://app.example.com/auth/github/callback',
    }),
    codeVerifier: z
        .string()
        .min(43)
        .max(128)
        .regex(AuthSocialCodeVerifierRegex)
        .meta({
            description:
                'PKCE code verifier whose S256 challenge the authorize request carried',
            example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        }),
    nonce: z.string().min(1).max(128).meta({
        description:
            'Nonce from the social nonce route, sent to GitHub as the OAuth state',
        example: 'qG3vN8xLk2mZpW9tYc4RfH7bJd5sAe1u',
    }),
});

/** @public */
export type AuthSocialGithubRequestDto = z.infer<
    typeof AuthSocialGithubRequestSchema
>;
