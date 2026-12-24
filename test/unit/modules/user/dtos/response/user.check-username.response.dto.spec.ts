import { UserCheckUsernameResponseSchema } from '@modules/user/dtos/response/user.check-username.response.dto';

describe('UserCheckUsernameResponseSchema', () => {
    const row = { badWord: false, exist: false, pattern: true };

    it('parses a row into exactly the declared fields', () => {
        const result = UserCheckUsernameResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = UserCheckUsernameResponseSchema.parse({
            ...row,
            username: 'johnSmith123',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(UserCheckUsernameResponseSchema.shape.badWord.meta()).toEqual({
            description: 'Whether the value contains a blocked word',
            example: false,
        });
        expect(UserCheckUsernameResponseSchema.shape.exist.meta()).toEqual({
            description: 'Whether the value already exists',
            example: false,
        });
        expect(UserCheckUsernameResponseSchema.shape.pattern.meta()).toEqual({
            description: 'Whether the username matches the allowed pattern',
            example: true,
        });
    });
});
