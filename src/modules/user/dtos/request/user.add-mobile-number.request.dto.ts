import { HelperNumberDigitsRegex } from '@common/helper/constants/helper.constant';
import { z } from 'zod';
import { CountryPhoneCodeRegex } from '@modules/country/constants/country.constant';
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
            .min(8)
            .max(14)
            .regex(HelperNumberDigitsRegex)
            .meta({
                description: 'Mobile number without the country phone code',
                example: `8${faker.string.fromCharacters('1234567890', {
                    min: 7,
                    max: 11,
                })}`,
            }),
        phoneCode: z.string().min(2).max(5).regex(CountryPhoneCodeRegex).meta({
            description:
                'Country calling code of the mobile number in E.164 form, with the leading plus',
            example: '+62',
        }),
    })
    .refine(
        ({ phoneCode, number }) => phoneCode.length - 1 + number.length <= 15,
        {
            path: ['number'],
            message: 'request.error.tooBig',
        }
    );

/** @public */
export type UserAddMobileNumberRequestDto = z.infer<
    typeof UserAddMobileNumberRequestSchema
>;
