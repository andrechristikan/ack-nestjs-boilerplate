import { z } from 'zod';
import { faker } from '@faker-js/faker';
import { EnumUserSignUpFrom } from '@generated/prisma-client/client';
import { UserCreateRequestSchema } from '@modules/user/dtos/request/user.create.request.dto';
import {
    UserPasswordMaxLength,
    UserPasswordMinLength,
} from '@modules/user/constants/user.constant';

/** @public */
export const UserSignUpRequestSchema = UserCreateRequestSchema.omit({
    roleId: true,
}).extend({
    password: z
        .string()
        .min(UserPasswordMinLength)
        .max(UserPasswordMaxLength)
        .meta({
            description: 'string password',
            example: `${faker.string.alphanumeric(5).toLowerCase()}${faker.string
                .alphanumeric(5)
                .toUpperCase()}@@!123`,
        }),
    marketing: z.boolean().meta({
        description: 'boolean marketing',
        example: true,
    }),
    cookies: z.boolean().meta({
        description: 'boolean cookies',
        example: true,
    }),
    from: z.enum([EnumUserSignUpFrom.mobile, EnumUserSignUpFrom.website]).meta({
        description: 'enum user sign up from',
        example: EnumUserSignUpFrom.mobile,
    }),
    inviteToken: z
        .string()
        .min(1)
        .max(200)
        .optional()
        .meta({
            description:
                'Optional plain workspace invite token. When provided, the account also joins the invited workspace and starts there, beside its own personal workspace. At most 200 characters',
            example: faker.string.alphanumeric(100),
        }),
});

/** @public */
export type UserSignUpRequestDto = z.infer<typeof UserSignUpRequestSchema>;
