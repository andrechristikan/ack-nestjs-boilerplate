import { UserCreateRequestSchema } from '@modules/user/dtos/request/user.create.request.dto';

describe('UserCreateRequestSchema', () => {
    const payload = {
        username: 'developer123',
        email: 'john.doe@example.com',
        roleId: '507f1f77bcf86cd799439011',
        name: 'john doe',
        countryId: '507f1f77bcf86cd799439012',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserCreateRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses a payload with no name', () => {
        const { name: _name, ...rest } = payload;

        const result = UserCreateRequestSchema.parse(rest);

        expect(result).toEqual(rest);
    });

    it('rejects an email failing the custom email validation with its message path', () => {
        const result = UserCreateRequestSchema.safeParse({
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

    it('rejects a roleId that is not a Mongo id', () => {
        const result = UserCreateRequestSchema.safeParse({
            ...payload,
            roleId: 'not-an-id',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['roleId'], code: 'too_small' }),
            expect.objectContaining({
                path: ['roleId'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = UserCreateRequestSchema.safeParse({
            ...payload,
            isAdmin: true,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('trims and lower-cases the name and rejects a whitespace-only name', () => {
        expect(
            UserCreateRequestSchema.parse({ ...payload, name: '  John DOE  ' })
                .name
        ).toBe('john doe');
        expect(
            UserCreateRequestSchema.safeParse({ ...payload, name: '   ' }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({ path: ['name'], code: 'too_small' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(UserCreateRequestSchema.shape.username.in.meta()).toEqual({
            description: 'username to claim',
            example: 'john_doe123',
        });
        expect(UserCreateRequestSchema.shape.email.in.meta()).toEqual({
            description: 'Email address of the user to create',
            example: expect.any(String),
        });
        expect(UserCreateRequestSchema.shape.roleId.meta()).toEqual({
            description: 'Identifier of the role to assign',
            example: expect.any(String),
        });
        expect(UserCreateRequestSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user to create',
            example: expect.any(String),
        });
        expect(UserCreateRequestSchema.shape.countryId.meta()).toEqual({
            description: 'Identifier of the user country',
            example: expect.any(String),
        });
    });
});
