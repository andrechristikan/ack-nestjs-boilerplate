import { AnalyticRiskScoreUserQuerySchema } from '@modules/analytic/dtos/analytic.risk-score-user-query.dto';

describe('AnalyticRiskScoreUserQuerySchema', () => {
    const data = {
        userId: 'userId-1',
        score: 1,
        band: 'monitor',
        contributingSignalCodes: ['sessionAfterAdmin'],
    };
    const row = { computedAt: new Date('2025-01-01T00:00:00.000Z'), data };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticRiskScoreUserQuerySchema.parse([
            {
                ...row,
                data: { ...data, undeclared: 'extra' },
                undeclared: 'extra',
            },
        ]);

        expect(result).toEqual([row]);
    });

    it('parses a null computedAt and a null data', () => {
        const result = AnalyticRiskScoreUserQuerySchema.parse([
            { computedAt: null, data: null },
        ]);

        expect(result).toEqual([{ computedAt: null, data: null }]);
    });

    it('refuses a payload with 0.computedAt that is not a date', () => {
        const result = AnalyticRiskScoreUserQuerySchema.safeParse([
            { ...row, computedAt: 'not-a-date' },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'computedAt'],
                code: 'invalid_type',
            }),
        ]);
    });
});
