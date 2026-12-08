import {
    EnumDevicePlatform,
    EnumUserLoginFrom,
} from '@generated/prisma-client/client';
import { UserCreateSocialGoogleRequestSchema } from '@modules/user/dtos/request/user.create-social-google.request.dto';

describe('UserCreateSocialGoogleRequestSchema', () => {
    const payload = {
        username: 'developer123',
        name: 'john doe',
        countryId: '019b0000-0000-7000-8000-000000000012',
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
});
