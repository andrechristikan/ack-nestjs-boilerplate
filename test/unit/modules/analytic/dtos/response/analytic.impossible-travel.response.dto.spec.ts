import { AnalyticImpossibleTravelResponseSchema } from '@modules/analytic/dtos/response/analytic.impossible-travel.response.dto';

describe('AnalyticImpossibleTravelResponseSchema', () => {
    const row = {
        userId: 'user-1',
        fromSessionId: 'session-1',
        toSessionId: 'session-2',
        distanceKm: 1200.5,
        deltaMs: 60000,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticImpossibleTravelResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticImpossibleTravelResponseSchema.parse({
            ...row,
            password: 'secret',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticImpossibleTravelResponseSchema.shape.userId.meta()
        ).toEqual({
            description: 'Identifier of the user who moved',
            example: expect.any(String),
        });
        expect(
            AnalyticImpossibleTravelResponseSchema.shape.fromSessionId.meta()
        ).toEqual({
            description: 'Identifier of the session the travel started from',
            example: expect.any(String),
        });
        expect(
            AnalyticImpossibleTravelResponseSchema.shape.toSessionId.meta()
        ).toEqual({
            description: 'Identifier of the session the travel ended at',
            example: expect.any(String),
        });
        expect(
            AnalyticImpossibleTravelResponseSchema.shape.distanceKm.meta()
        ).toEqual({
            description: 'Distance between the two sessions in kilometers',
            example: expect.any(Number),
        });
        expect(
            AnalyticImpossibleTravelResponseSchema.shape.deltaMs.meta()
        ).toEqual({
            description:
                'Elapsed time between the two sessions in milliseconds',
            example: expect.any(Number),
        });
    });
});
