import { AnalyticImpossibleTravelQuerySchema } from '@modules/analytic/dtos/analytic.impossible-travel-query.dto';

describe('AnalyticImpossibleTravelQuerySchema', () => {
    const row = {
        userId: 'userId-1',
        fromSessionId: 'sessionId-1',
        toSessionId: 'sessionId-2',
        distanceKm: 1.5,
        deltaMs: 2,
        occurredAt: new Date('2026-01-02T03:04:05.000Z'),
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticImpossibleTravelQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with a null 0.occurredAt', () => {
        const result = AnalyticImpossibleTravelQuerySchema.safeParse([
            { ...row, occurredAt: null },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'occurredAt'],
                code: 'invalid_type',
            }),
        ]);
    });
});
