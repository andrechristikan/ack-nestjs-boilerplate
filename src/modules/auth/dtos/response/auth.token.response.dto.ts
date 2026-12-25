import { z } from 'zod';
import { faker } from '@faker-js/faker';
import { EnumRoleType } from '@generated/prisma-client/client';

/** @public */
export const AuthTokenResponseSchema = z.object({
    tokenType: z.string().meta({
        description: 'Token type prefix sent with the access token',
        example: 'Bearer',
    }),
    roleType: z.enum(EnumRoleType).meta({
        description: 'Role type encoded in the issued tokens',
        example: EnumRoleType.user,
    }),
    expiresInSeconds: z.number().meta({
        description: 'access token lifetime in seconds',
        example: 3600,
    }),
    accessToken: z.string().meta({
        description: 'JWT access token',
        example: faker.string.alphanumeric(64),
    }),
    refreshToken: z.string().meta({
        description: 'JWT refresh token',
        example: faker.string.alphanumeric(64),
    }),
});

/** @public */
export type AuthTokenResponseDto = z.infer<typeof AuthTokenResponseSchema>;
