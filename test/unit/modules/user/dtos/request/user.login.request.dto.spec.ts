import {
    EnumDevicePlatform,
    EnumUserLoginFrom,
} from '@generated/prisma-client/client';
import { UserLoginRequestSchema } from '@modules/user/dtos/request/user.login.request.dto';

describe('UserLoginRequestSchema', () => {
    const payload = {
        email: 'john.doe@example.com',
        password: 'password123',
        from: EnumUserLoginFrom.website,
        device: {
            fingerprint: 'abc123def456ghi789jkl012mno345pq',
            name: "John's iPhone",
            platform: EnumDevicePlatform.ios,
            notificationToken: 'fcm-token-1',
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserLoginRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('trims and lower-cases the email', () => {
        const result = UserLoginRequestSchema.parse({
            ...payload,
            email: '  John.Doe@Example.com  ',
        });

        expect(result).toEqual(payload);
    });

    it('rejects an email failing the custom email validation with its message path', () => {
        const result = UserLoginRequestSchema.safeParse({
            ...payload,
            email: 'not-an-email',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                code: 'custom',
                path: ['email'],
                message: 'request.error.email.invalid',
            }),
        ]);
    });

    it('accepts an email of 100 characters', () => {
        const email = `${'a'.repeat(64)}@${'b'.repeat(31)}.com`;

        const result = UserLoginRequestSchema.safeParse({
            ...payload,
            email,
        });

        expect(email).toHaveLength(100);
        expect(result.success).toBe(true);
    });

    it('rejects an email of 101 characters with a too_big issue', () => {
        const email = `${'a'.repeat(64)}@${'b'.repeat(32)}.com`;

        const result = UserLoginRequestSchema.safeParse({
            ...payload,
            email,
        });

        expect(email).toHaveLength(101);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ code: 'too_big', path: ['email'] }),
        ]);
    });

    it('rejects a device missing the fingerprint', () => {
        const { fingerprint: _fingerprint, ...deviceWithoutFingerprint } =
            payload.device;

        const result = UserLoginRequestSchema.safeParse({
            ...payload,
            device: deviceWithoutFingerprint,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['device', 'fingerprint'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = UserLoginRequestSchema.safeParse({
            ...payload,
            rememberMe: true,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts a password of 64 characters and rejects one of 65', () => {
        expect(() =>
            UserLoginRequestSchema.parse({
                ...payload,
                password: 'a'.repeat(64),
            })
        ).not.toThrow();
        const result = UserLoginRequestSchema.safeParse({
            ...payload,
            password: 'a'.repeat(65),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_big' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(UserLoginRequestSchema.shape.email.in.meta()).toEqual({
            description: 'Email address used to log in',
            example: expect.any(String),
        });
        expect(UserLoginRequestSchema.shape.password.meta()).toEqual({
            description: 'string password, at most 64 characters',
            example: expect.any(String),
        });
        expect(UserLoginRequestSchema.shape.from.meta()).toEqual({
            description: 'from where the user is logging in',
            example: 'website',
        });
        expect(UserLoginRequestSchema.shape.device.meta()).toEqual({
            description: 'Device information',
        });
    });
});
