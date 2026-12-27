import { EnumAnalyticFraudBand } from '@modules/analytic/enums/analytic.enum';
import { AnalyticFraudRiskScoreUserResponseSchema } from '@modules/analytic/dtos/response/analytic.fraud-risk-score-user.response.dto';

describe('AnalyticFraudRiskScoreUserResponseSchema', () => {
    const row = {
        userId: 'user-1',
        score: 0,
        band: EnumAnalyticFraudBand.monitor,
        contributingSignalCodes: [],
    };

    it('parses a row with its computedAt', () => {
        const computedAt = new Date('2026-03-01T00:15:00.000Z');

        const result = AnalyticFraudRiskScoreUserResponseSchema.parse({
            ...row,
            computedAt,
        });

        expect(result).toEqual({ ...row, computedAt });
    });

    it('parses a null computedAt before the first run', () => {
        const result = AnalyticFraudRiskScoreUserResponseSchema.parse({
            ...row,
            computedAt: null,
        });

        expect(result).toEqual({ ...row, computedAt: null });
    });

    it('rejects a row with no computedAt', () => {
        const result = AnalyticFraudRiskScoreUserResponseSchema.safeParse(row);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['computedAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticFraudRiskScoreUserResponseSchema.shape.userId.meta()
        ).toEqual({
            description: 'Identifier of the scored user',
            example: expect.any(String),
        });
        expect(
            AnalyticFraudRiskScoreUserResponseSchema.shape.score.meta()
        ).toEqual({
            description: 'Weighted fraud score of the user',
            example: expect.any(Number),
        });
        expect(
            AnalyticFraudRiskScoreUserResponseSchema.shape.band.meta()
        ).toEqual({
            description: 'Band the score falls into',
            example: 'review',
        });
        expect(
            AnalyticFraudRiskScoreUserResponseSchema.shape.contributingSignalCodes.meta()
        ).toEqual({
            description: 'Signal codes that contributed to the score',
            example: ['nearLockout', 'sharedFingerprint'],
        });
        expect(
            AnalyticFraudRiskScoreUserResponseSchema.shape.computedAt.meta()
        ).toEqual({
            description:
                'When the risk score job last ran; null before the first run',
            example: expect.any(Date),
        });
    });
});
