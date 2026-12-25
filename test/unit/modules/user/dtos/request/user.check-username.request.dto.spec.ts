import { UserCheckUsernameRequestSchema } from '@modules/user/dtos/request/user.check-username.request.dto';

describe('UserCheckUsernameRequestSchema', () => {
    const payload = { username: 'developer123' };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserCheckUsernameRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('rejects an undeclared key', () => {
        const result = UserCheckUsernameRequestSchema.safeParse({
            ...payload,
            email: 'x',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(UserCheckUsernameRequestSchema.shape.username.in.meta()).toEqual(
            {
                description: 'username to claim',
                example: 'john_doe123',
            }
        );
    });
});
