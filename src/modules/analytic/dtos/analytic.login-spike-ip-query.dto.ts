import type { IAnalyticLoginSpikeIp } from '@modules/analytic/interfaces/analytic.interface';
import { z } from 'zod';

/** @public */
export const AnalyticLoginSpikeIpQuerySchema = z.array(
    z.object({
        ipAddress: z.string(),
        uniqueUsers: z.number(),
        attempts: z.number(),
    })
) satisfies z.ZodType<IAnalyticLoginSpikeIp[]>;

/** @public */
export type AnalyticLoginSpikeIpQueryDto = z.infer<
    typeof AnalyticLoginSpikeIpQuerySchema
>;
