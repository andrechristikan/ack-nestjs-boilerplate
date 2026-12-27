import { UserSendEmailVerificationRequestSchema } from '@modules/user/dtos/request/user.send-email-verification.request.dto';

describe('UserSendEmailVerificationRequestSchema', () => {
    const payload = { email: 'john.doe@example.com' };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserSendEmailVerificationRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('rejects an undeclared key', () => {
        const result = UserSendEmailVerificationRequestSchema.safeParse({
            ...payload,
            username: 'john',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            UserSendEmailVerificationRequestSchema.shape.email.in.meta()
        ).toEqual({
            description: 'Email address used to log in',
            example: expect.any(String),
        });
    });
});
