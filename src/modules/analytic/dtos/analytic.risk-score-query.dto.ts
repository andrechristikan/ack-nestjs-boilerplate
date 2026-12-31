import {
    EnumAnalyticFraudBand,
    EnumAnalyticFraudContributingSignal,
} from '@modules/analytic/enums/analytic.enum';
import { z } from 'zod';

/** @public */
export const AnalyticRiskScoreQuerySchema = z.array(
    z.object({
        userId: z.string(),
        score: z.number(),
        band: z.enum(EnumAnalyticFraudBand),
        signals: z.array(z.enum(EnumAnalyticFraudContributingSignal)),
    })
);

/** @public */
export type AnalyticRiskScoreQueryDto = z.infer<
    typeof AnalyticRiskScoreQuerySchema
>;
