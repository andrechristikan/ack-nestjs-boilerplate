import { z } from 'zod';

/** @public */
export const AnalyticFraudCountQuerySchema = z.array(
    z.object({ n: z.number() })
);

/** @public */
export type AnalyticFraudCountQueryDto = z.infer<
    typeof AnalyticFraudCountQuerySchema
>;
