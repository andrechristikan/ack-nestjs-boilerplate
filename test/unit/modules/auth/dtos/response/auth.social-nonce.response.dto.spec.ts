import { AuthSocialNonceResponseSchema } from '@modules/auth/dtos/response/auth.social-nonce.response.dto';

describe('AuthSocialNonceResponseSchema', () => {
    const row = {
        nonce: 'plain-nonce',
        expiredAt: new Date('2026-01-01T00:05:00.000Z'),
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AuthSocialNonceResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AuthSocialNonceResponseSchema.parse({
            ...row,
            nonceHash: 'hash-of-nonce',
        });

        expect(result).toEqual(row);
    });

    it('rejects a row missing the nonce', () => {
        const result = AuthSocialNonceResponseSchema.safeParse({
            expiredAt: row.expiredAt,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['nonce'], code: 'invalid_type' }),
        ]);
    });

    it('rejects a row missing the expiry', () => {
        const result = AuthSocialNonceResponseSchema.safeParse({
            nonce: row.nonce,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['expiredAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(AuthSocialNonceResponseSchema.shape.nonce.meta()).toEqual({
            description:
                'One-time value the client passes to the social provider when it starts a login',
            example: expect.any(String),
        });
        expect(AuthSocialNonceResponseSchema.shape.expiredAt.meta()).toEqual({
            description: 'Date the nonce stops being accepted',
            example: expect.any(Date),
        });
    });
});
