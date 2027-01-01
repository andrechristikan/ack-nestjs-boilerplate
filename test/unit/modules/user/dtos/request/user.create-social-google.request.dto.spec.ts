import {
    EnumDevicePlatform,
    EnumUserLoginFrom,
} from '@generated/prisma-client/client';
import { UserCreateSocialGoogleRequestSchema } from '@modules/user/dtos/request/user.create-social-google.request.dto';

describe('UserCreateSocialGoogleRequestSchema', () => {
    const payload = {
        username: 'developer123',
        name: 'john doe',
        countryId: '507f1f77bcf86cd799439012',
        marketing: true,
        cookies: true,
        inviteToken: 'a1b2c3d4e5',
        from: EnumUserLoginFrom.website,
        device: {
            fingerprint: 'abc123def456ghi789jkl012mno345pq',
            name: "John's iPhone",
            platform: EnumDevicePlatform.ios,
            notificationToken: 'fcm-token-1',
        },
        code: 'code-john',
        redirectUri: 'https://app.example.com/auth/google/callback',
        codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        nonce: 'plain-nonce',
    };

    it('parses the social sign-up fields and the four Google fields into exactly the declared fields', () => {
        const result = UserCreateSocialGoogleRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('rejects a body without the Google code', () => {
        const { code: _code, ...withoutCode } = payload;

        const result =
            UserCreateSocialGoogleRequestSchema.safeParse(withoutCode);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'invalid_type' }),
        ]);
    });

    it('rejects a body without the sign-up username', () => {
        const { username: _username, ...withoutUsername } = payload;

        const result =
            UserCreateSocialGoogleRequestSchema.safeParse(withoutUsername);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['username'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an undeclared email key', () => {
        const result = UserCreateSocialGoogleRequestSchema.safeParse({
            ...payload,
            email: 'john.doe@example.com',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            UserCreateSocialGoogleRequestSchema.shape.username.in.meta()
        ).toEqual({
            description: 'username to claim',
            example: 'john_doe123',
        });
        expect(UserCreateSocialGoogleRequestSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user to create',
            example: expect.any(String),
        });
        expect(
            UserCreateSocialGoogleRequestSchema.shape.countryId.meta()
        ).toEqual({
            description: 'Identifier of the user country',
            example: expect.any(String),
        });
        expect(
            UserCreateSocialGoogleRequestSchema.shape.marketing.meta()
        ).toEqual({
            description: 'boolean marketing',
            example: true,
        });
        expect(
            UserCreateSocialGoogleRequestSchema.shape.cookies.meta()
        ).toEqual({
            description: 'boolean cookies',
            example: true,
        });
        expect(
            UserCreateSocialGoogleRequestSchema.shape.inviteToken.meta()
        ).toEqual({
            description:
                'Optional plain workspace invite token. When provided, the account also joins the invited workspace and starts there, beside its own personal workspace. At most 200 characters',
            example: expect.any(String),
        });
        expect(UserCreateSocialGoogleRequestSchema.shape.from.meta()).toEqual({
            description: 'from where the user is logging in',
            example: 'website',
        });
        expect(UserCreateSocialGoogleRequestSchema.shape.device.meta()).toEqual(
            {
                description: 'Device information',
            }
        );
        expect(UserCreateSocialGoogleRequestSchema.shape.code.meta()).toEqual({
            description:
                'Authorization code Google returned to the redirect URI',
            example: '4/0AanRRrtJ3kQw8xLmZ2v7N',
        });
        expect(
            UserCreateSocialGoogleRequestSchema.shape.redirectUri.meta()
        ).toEqual({
            description:
                'Redirect URI of the authorize request, one registered on the Google OAuth web client',
            example: 'https://app.example.com/auth/google/callback',
        });
        expect(
            UserCreateSocialGoogleRequestSchema.shape.codeVerifier.meta()
        ).toEqual({
            description:
                'PKCE code verifier whose S256 challenge the authorize request carried',
            example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        });
        expect(UserCreateSocialGoogleRequestSchema.shape.nonce.meta()).toEqual({
            description:
                'Nonce from the social nonce route, sent to Google as the nonce of the authorize request',
            example: 'qG3vN8xLk2mZpW9tYc4RfH7bJd5sAe1u',
        });
    });
});
