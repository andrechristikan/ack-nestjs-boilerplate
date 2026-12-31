import { EnumUserSignUpFrom } from '@generated/prisma-client/client';
import { UserSignUpRequestSchema } from '@modules/user/dtos/request/user.sign-up.request.dto';

describe('UserSignUpRequestSchema', () => {
    const payload = {
        username: 'developer123',
        email: 'john.doe@example.com',
        name: 'john doe',
        countryId: '019b0000-0000-7000-8000-000000000012',
        password: 'abcDE12345@@!',
        marketing: true,
        cookies: true,
        from: EnumUserSignUpFrom.mobile,
        inviteToken: 'a1b2c3d4e5',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserSignUpRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses a payload with no inviteToken', () => {
        const { inviteToken: _inviteToken, ...rest } = payload;

        const result = UserSignUpRequestSchema.parse(rest);

        expect(result).toEqual(rest);
    });

    it('trims and lower-cases the name inherited from the create schema', () => {
        const result = UserSignUpRequestSchema.parse({
            ...payload,
            name: '  John DOE  ',
        });

        expect(result.name).toBe('john doe');
    });

    it('accepts an all-lowercase 8-character password', () => {
        const result = UserSignUpRequestSchema.parse({
            ...payload,
            password: 'abcdefgh',
        });

        expect(result.password).toBe('abcdefgh');
    });

    it('accepts a 64-character password', () => {
        const password = 'a'.repeat(64);

        const result = UserSignUpRequestSchema.parse({ ...payload, password });

        expect(result.password).toBe(password);
    });

    it('rejects a 7-character password', () => {
        const result = UserSignUpRequestSchema.safeParse({
            ...payload,
            password: 'abcdefg',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_small' }),
        ]);
    });

    it('rejects a 65-character password', () => {
        const result = UserSignUpRequestSchema.safeParse({
            ...payload,
            password: 'a'.repeat(65),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['password'], code: 'too_big' }),
        ]);
    });

    it('rejects a sign-up origin outside mobile and website', () => {
        const result = UserSignUpRequestSchema.safeParse({
            ...payload,
            from: EnumUserSignUpFrom.admin,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['from'], code: 'invalid_value' }),
        ]);
    });

    it('rejects an undeclared roleId key', () => {
        const result = UserSignUpRequestSchema.safeParse({
            ...payload,
            roleId: '019b0000-0000-7000-8000-000000000011',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts a inviteToken of 200 characters and rejects one of 201', () => {
        expect(() =>
            UserSignUpRequestSchema.parse({
                ...payload,
                inviteToken: 'a'.repeat(200),
            })
        ).not.toThrow();
        const result = UserSignUpRequestSchema.safeParse({
            ...payload,
            inviteToken: 'a'.repeat(201),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['inviteToken'], code: 'too_big' }),
        ]);
    });
});
