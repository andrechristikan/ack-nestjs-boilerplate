import { UserMobileNumberResponseSchema } from '@modules/user/dtos/response/user.mobile-number.response.dto';

describe('UserMobileNumberResponseSchema', () => {
    const country = {
        id: 'country-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        name: 'Indonesia',
        alpha2Code: 'ID',
        alpha3Code: 'IDN',
        phoneCode: ['62'],
        continent: 'Asia',
        timezone: 'Asia/Jakarta',
    };

    const row = {
        id: 'mobile-number-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        number: '81234567890',
        phoneCode: '62',
        country,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = UserMobileNumberResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips deletedAt and deletedBy inherited from DatabaseResponseSchema', () => {
        const result = UserMobileNumberResponseSchema.parse({
            ...row,
            deletedAt: null,
            deletedBy: null,
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(UserMobileNumberResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(UserMobileNumberResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(UserMobileNumberResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(UserMobileNumberResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(UserMobileNumberResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(UserMobileNumberResponseSchema.shape.number.meta()).toEqual({
            description: 'Mobile number without the country phone code',
            example: expect.any(String),
        });
        expect(UserMobileNumberResponseSchema.shape.phoneCode.meta()).toEqual({
            description: 'Country calling code of the mobile number',
            example: expect.any(String),
        });
        expect(UserMobileNumberResponseSchema.shape.country.meta()).toEqual({
            description: 'Country of the mobile number',
        });
    });
});
