import { EnumRoleType } from '@generated/prisma-client/client';
import { AuthTokenResponseSchema } from '@modules/auth/dtos/response/auth.token.response.dto';

describe('AuthTokenResponseSchema', () => {
    const token = {
        tokenType: 'Bearer',
        roleType: EnumRoleType.user,
        expiresInSeconds: 3600,
        accessToken: 'access-token-value',
        refreshToken: 'refresh-token-value',
    };

    it('parses a token pair into exactly the declared fields', () => {
        const result = AuthTokenResponseSchema.parse(token);

        expect(result).toEqual(token);
    });

    it('strips an undeclared key', () => {
        const result = AuthTokenResponseSchema.parse({
            ...token,
            jti: 'jti-value',
        });

        expect(result).toEqual(token);
    });

    it('strips the stale expiresIn key', () => {
        const result = AuthTokenResponseSchema.parse({
            ...token,
            expiresIn: 3600,
        });

        expect(result).toEqual(token);
    });

    it('declares the description and example of every field', () => {
        const { shape } = AuthTokenResponseSchema;

        expect(shape.tokenType.meta()).toEqual({
            description: 'Token type prefix sent with the access token',
            example: 'Bearer',
        });
        expect(shape.roleType.meta()).toEqual({
            description: 'Role type encoded in the issued tokens',
            example: EnumRoleType.user,
        });
        expect(shape.expiresInSeconds.meta()).toEqual({
            description: 'access token lifetime in seconds',
            example: 3600,
        });
        expect(shape.accessToken.meta()).toEqual({
            description: 'JWT access token',
            example: expect.any(String),
        });
        expect(shape.refreshToken.meta()).toEqual({
            description: 'JWT refresh token',
            example: expect.any(String),
        });
    });
});
