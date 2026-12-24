import { EnumUserSocialProvider } from '@generated/prisma-client/client';
import { UserSocialResponseSchema } from '@modules/user/dtos/response/user.social.response.dto';

describe('UserSocialResponseSchema', () => {
    const createdAt: Date = new Date('2026-01-01T00:00:00.000Z');
    const row = {
        id: 'social-bramble',
        provider: EnumUserSocialProvider.socialGoogle,
        createdAt,
        updatedAt: createdAt,
    };

    it('parses a row into exactly the declared fields', () => {
        expect(UserSocialResponseSchema.parse(row)).toEqual(row);
    });

    it('drops subject, encryptedToken, and tokenClientId', () => {
        const result = UserSocialResponseSchema.parse({
            ...row,
            userId: 'user-bramble',
            subject: 'subject-bramble',
            encryptedToken: 'sealed-bramble',
            tokenClientId: 'client-bramble',
        });

        expect(result).toEqual(row);
    });

    it.each(Object.values(EnumUserSocialProvider))(
        'accepts the provider %s',
        provider => {
            expect(
                UserSocialResponseSchema.safeParse({ ...row, provider }).success
            ).toBe(true);
        }
    );

    it('rejects a provider outside the enum', () => {
        expect(
            UserSocialResponseSchema.safeParse({ ...row, provider: 'password' })
                .error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['provider'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(UserSocialResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(UserSocialResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(UserSocialResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(UserSocialResponseSchema.shape.provider.meta()).toEqual({
            description: 'Linked social provider',
            example: 'socialGoogle',
        });
    });
});
