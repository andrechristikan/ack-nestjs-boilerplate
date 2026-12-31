import { AnalyticRiskScoreSnapshotDataSchema } from '@modules/analytic/dtos/analytic.risk-score-snapshot-data.dto';
import { z } from 'zod';

/** @public */
export const AnalyticRiskScoreUserQuerySchema = z.array(
    z.object({
        computedAt: z.date().nullable(),
        data: AnalyticRiskScoreSnapshotDataSchema.nullable(),
    })
);

/** @public */
export type AnalyticRiskScoreUserQueryDto = z.infer<
    typeof AnalyticRiskScoreUserQuerySchema
>;
