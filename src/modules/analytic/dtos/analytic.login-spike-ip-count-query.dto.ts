import { z } from 'zod';

/** @public */
export const AnalyticLoginSpikeIpCountQuerySchema = z.array(
    z.object({ n: z.number() })
);

/** @public */
export type AnalyticLoginSpikeIpCountQueryDto = z.infer<
    typeof AnalyticLoginSpikeIpCountQuerySchema
>;
