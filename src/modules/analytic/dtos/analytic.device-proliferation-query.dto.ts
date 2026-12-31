import { z } from 'zod';

/** @public */
export const AnalyticDeviceProliferationQuerySchema = z.array(
    z.union([
        z.object({
            avg: z.number(),
            stdDev: z.number(),
            userId: z.string(),
            deviceCount: z.number(),
            zScore: z.number(),
        }),
        z.object({ avg: z.number(), stdDev: z.number(), userId: z.null() }),
    ])
);

/** @public */
export type AnalyticDeviceProliferationQueryDto = z.infer<
    typeof AnalyticDeviceProliferationQuerySchema
>;
