import { CountryResponseSchema } from '@modules/country/dtos/response/country.response.dto';

describe('CountryResponseSchema', () => {
    const row = {
        id: '507f1f77bcf86cd799439011',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        name: 'Indonesia',
        alpha2Code: 'ID',
        alpha3Code: 'IDN',
        phoneCode: ['62'],
        continent: 'Asia',
        timezone: 'Asia/Jakarta',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = CountryResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = CountryResponseSchema.parse({
            ...row,
            extra: 'unexpected',
        });

        expect(result).toEqual(row);
    });

    it('rejects a missing required field', () => {
        const { name: _name, ...withoutName } = row;

        const result = CountryResponseSchema.safeParse(withoutName);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['name'], code: 'invalid_type' }),
        ]);
    });

    it('rejects an alpha2Code that is not exactly two characters', () => {
        const result = CountryResponseSchema.safeParse({
            ...row,
            alpha2Code: 'IDN',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['alpha2Code'], code: 'too_big' }),
        ]);
    });

    it('declares a continent name as the continent example', () => {
        const { example } = CountryResponseSchema.shape.continent.meta() ?? {};

        expect([
            'Africa',
            'Antarctica',
            'Asia',
            'Europe',
            'North America',
            'Oceania',
            'South America',
        ]).toContain(example);
    });

    it('declares the description and example of every field', () => {
        expect(CountryResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(CountryResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(CountryResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(CountryResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(CountryResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(CountryResponseSchema.shape.name.meta()).toEqual({
            description: 'Country name',
            example: expect.any(String),
        });
        expect(CountryResponseSchema.shape.alpha2Code.meta()).toEqual({
            description: 'Country code, Alpha 2 code version',
            example: expect.any(String),
        });
        expect(CountryResponseSchema.shape.alpha3Code.meta()).toEqual({
            description: 'Country code, Alpha 3 code version',
            example: expect.any(String),
        });
        expect(CountryResponseSchema.shape.phoneCode.meta()).toEqual({
            description: 'Country phone code',
            example: [expect.any(String)],
        });
        expect(CountryResponseSchema.shape.continent.meta()).toEqual({
            description: 'Continent the country belongs to',
            example: expect.any(String),
        });
        expect(CountryResponseSchema.shape.timezone.meta()).toEqual({
            description: 'Timezone of the country',
            example: expect.any(String),
        });
    });
});
