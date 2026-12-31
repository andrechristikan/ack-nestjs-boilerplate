import { AnalyticRiskScoreQuerySchema } from '@modules/analytic/dtos/analytic.risk-score-query.dto';

describe('AnalyticRiskScoreQuerySchema', () => {
    const row = {
        userId: 'userId-1',
        score: 50,
        band: 'review',
        signals: ['sessionAfterAdmin'],
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticRiskScoreQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with an undeclared 0.band', () => {
        const result = AnalyticRiskScoreQuerySchema.safeParse([
            { ...row, band: 'undeclared' },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'band'],
                code: 'invalid_value',
            }),
        ]);
    });
});
