import { RequestGeoLocationResponseSchema } from '@common/request/dtos/response/request.geo-location.response.dto';

describe('RequestGeoLocationResponseSchema', () => {
    const payload = {
        latitude: -6.2,
        longitude: 106.816666,
        country: 'Indonesia',
        region: 'Jakarta',
        city: 'Jakarta',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = RequestGeoLocationResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = RequestGeoLocationResponseSchema.parse({
            ...payload,
            extra: 'field',
        });

        expect(result).toEqual(payload);
    });

    it('rejects a missing required field', () => {
        const { latitude: _latitude, ...withoutLatitude } = payload;

        const result =
            RequestGeoLocationResponseSchema.safeParse(withoutLatitude);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['latitude'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(RequestGeoLocationResponseSchema.shape.latitude.meta()).toEqual({
            description: 'Latitude of the geo-location',
            example: expect.any(Number),
        });
        expect(RequestGeoLocationResponseSchema.shape.longitude.meta()).toEqual(
            {
                description: 'Longitude of the geo-location',
                example: expect.any(Number),
            }
        );
        expect(RequestGeoLocationResponseSchema.shape.country.meta()).toEqual({
            description: 'Country code of the geo-location',
            example: expect.any(String),
        });
        expect(RequestGeoLocationResponseSchema.shape.region.meta()).toEqual({
            description: 'Region code of the geo-location',
            example: expect.any(String),
        });
        expect(RequestGeoLocationResponseSchema.shape.city.meta()).toEqual({
            description: 'City name of the geo-location',
            example: expect.any(String),
        });
    });
});
