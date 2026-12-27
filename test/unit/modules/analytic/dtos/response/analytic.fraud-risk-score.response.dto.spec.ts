import {
    EnumAnalyticFraudBand,
    EnumAnalyticFraudContributingSignal,
} from '@modules/analytic/enums/analytic.enum';
import { AnalyticFraudRiskScoreResponseSchema } from '@modules/analytic/dtos/response/analytic.fraud-risk-score.response.dto';

describe('AnalyticFraudRiskScoreResponseSchema', () => {
    const row = {
        userId: 'user-1',
        score: 42,
        band: EnumAnalyticFraudBand.review,
        contributingSignalCodes: [
            EnumAnalyticFraudContributingSignal.nearLockout,
        ],
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticFraudRiskScoreResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticFraudRiskScoreResponseSchema.parse({
            ...row,
            password: 'hashed-password',
        });

        expect(result).toEqual(row);
    });

    it('rejects a band outside the fraud bands', () => {
        const result = AnalyticFraudRiskScoreResponseSchema.safeParse({
            ...row,
            band: 'medium',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['band'], code: 'invalid_value' }),
        ]);
    });

    it('rejects a contributing signal code outside the known signals', () => {
        const result = AnalyticFraudRiskScoreResponseSchema.safeParse({
            ...row,
            contributingSignalCodes: ['credentialStuffing'],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['contributingSignalCodes', 0],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticFraudRiskScoreResponseSchema.shape.userId.meta()
        ).toEqual({
            description: 'Identifier of the scored user',
            example: expect.any(String),
        });
        expect(AnalyticFraudRiskScoreResponseSchema.shape.score.meta()).toEqual(
            {
                description: 'Weighted fraud score of the user',
                example: expect.any(Number),
            }
        );
        expect(AnalyticFraudRiskScoreResponseSchema.shape.band.meta()).toEqual({
            description: 'Band the score falls into',
            example: 'review',
        });
        expect(
            AnalyticFraudRiskScoreResponseSchema.shape.contributingSignalCodes.meta()
        ).toEqual({
            description: 'Signal codes that contributed to the score',
            example: ['nearLockout', 'sharedFingerprint'],
        });
    });
});
