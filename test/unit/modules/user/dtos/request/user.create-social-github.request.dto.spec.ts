import {
    EnumDevicePlatform,
    EnumUserLoginFrom,
} from '@generated/prisma-client/client';
import { UserCreateSocialGithubRequestSchema } from '@modules/user/dtos/request/user.create-social-github.request.dto';

describe('UserCreateSocialGithubRequestSchema', () => {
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
        redirectUri: 'https://app.example.com/auth/github/callback',
        codeVerifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        nonce: 'plain-nonce',
    };

    it('parses the social sign-up fields and the four GitHub fields into exactly the declared fields', () => {
        const result = UserCreateSocialGithubRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('rejects a body without the GitHub code', () => {
        const { code: _code, ...withoutCode } = payload;

        const result =
            UserCreateSocialGithubRequestSchema.safeParse(withoutCode);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['code'], code: 'invalid_type' }),
        ]);
    });

    it('rejects a body without the sign-up username', () => {
        const { username: _username, ...withoutUsername } = payload;

        const result =
            UserCreateSocialGithubRequestSchema.safeParse(withoutUsername);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['username'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an undeclared email key', () => {
        const result = UserCreateSocialGithubRequestSchema.safeParse({
            ...payload,
            email: 'john.doe@example.com',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            UserCreateSocialGithubRequestSchema.shape.username.in.meta()
        ).toEqual({
            description: 'username to claim',
            example: 'john_doe123',
        });
        expect(UserCreateSocialGithubRequestSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user to create',
            example: expect.any(String),
        });
        expect(
            UserCreateSocialGithubRequestSchema.shape.countryId.meta()
        ).toEqual({
            description: 'Identifier of the user country',
            example: expect.any(String),
        });
        expect(
            UserCreateSocialGithubRequestSchema.shape.marketing.meta()
        ).toEqual({
            description: 'boolean marketing',
            example: true,
        });
        expect(
            UserCreateSocialGithubRequestSchema.shape.cookies.meta()
        ).toEqual({
            description: 'boolean cookies',
            example: true,
        });
        expect(
            UserCreateSocialGithubRequestSchema.shape.inviteToken.meta()
        ).toEqual({
            description:
                'Optional plain workspace invite token. When provided, the account also joins the invited workspace and starts there, beside its own personal workspace. At most 200 characters',
            example: expect.any(String),
        });
        expect(UserCreateSocialGithubRequestSchema.shape.from.meta()).toEqual({
            description: 'from where the user is logging in',
            example: 'website',
        });
        expect(UserCreateSocialGithubRequestSchema.shape.device.meta()).toEqual(
            {
                description: 'Device information',
            }
        );
        expect(UserCreateSocialGithubRequestSchema.shape.code.meta()).toEqual({
            description:
                'Authorization code GitHub returned to the redirect URI',
            example: 'b8f3c1d2e4a5f6071829',
        });
        expect(
            UserCreateSocialGithubRequestSchema.shape.redirectUri.meta()
        ).toEqual({
            description:
                'Redirect URI of the authorize request, the one registered on the GitHub OAuth app',
            example: 'https://app.example.com/auth/github/callback',
        });
        expect(
            UserCreateSocialGithubRequestSchema.shape.codeVerifier.meta()
        ).toEqual({
            description:
                'PKCE code verifier whose S256 challenge the authorize request carried',
            example: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        });
        expect(UserCreateSocialGithubRequestSchema.shape.nonce.meta()).toEqual({
            description:
                'Nonce from the social nonce route, sent to GitHub as the OAuth state',
            example: 'qG3vN8xLk2mZpW9tYc4RfH7bJd5sAe1u',
        });
    });
});
