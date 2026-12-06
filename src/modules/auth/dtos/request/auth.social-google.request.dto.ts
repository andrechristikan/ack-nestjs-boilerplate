import { z } from 'zod';
import { AuthSocialCodeVerifierRegex } from '@modules/auth/constants/auth.constant';

/** @public */
export const AuthSocialGoogleRequestSchema = z.strictObject({
    code: z.string().min(1).max(255).meta({
        description: 'Authorization code Google returned to the redirect URI',
        example: '4/0AanRRrtJ3kQw8xLmZ2v7N',
    }),
    redirectUri: z.url().max(2048).meta({
        description:
            'Redirect URI of the authorize request, one registered on the Google OAuth web client',
        example: 'https://app.example.com/auth/google/callback',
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
            'Nonce from the social nonce route, sent to Google as the nonce of the authorize request',
        example: 'qG3vN8xLk2mZpW9tYc4RfH7bJd5sAe1u',
    }),
});

/** @public */
export type AuthSocialGoogleRequestDto = z.infer<
    typeof AuthSocialGoogleRequestSchema
>;
