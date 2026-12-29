import { HelperNumberDigitsRegex } from '@common/helper/constants/helper.constant';
import { z } from 'zod';
import { faker } from '@faker-js/faker';
import { UserCreateRequestSchema } from '@modules/user/dtos/request/user.create.request.dto';
import { UserReauthenticationRequestSchema } from '@modules/user/dtos/request/user.reauthentication.request.dto';

/** @public */
export const UserAddMobileNumberRequestSchema = UserCreateRequestSchema.pick({
    countryId: true,
})
    .extend(UserReauthenticationRequestSchema.shape)
    .extend({
        number: z
            .string()
            .trim()
            .min(8)
            .max(22)
            .regex(HelperNumberDigitsRegex)
            .meta({
                description: 'Mobile number without the country phone code',
                example: `8${faker.string.fromCharacters('1234567890', {
                    min: 7,
                    max: 11,
                })}`,
            }),
        phoneCode: z
            .string()
            .trim()
            .min(1)
            .max(6)
            .regex(HelperNumberDigitsRegex)
            .meta({
                description: 'Country calling code of the mobile number',
                example: '62',
            }),
    });

/** @public */
export type UserAddMobileNumberRequestDto = z.infer<
    typeof UserAddMobileNumberRequestSchema
>;
