import { z } from 'zod';

/** @public */
export const AnalyticAuthConcurrentSessionsQuerySchema = z.array(
    z.object({ bucket: z.number(), count: z.number() })
);

/** @public */
export type AnalyticAuthConcurrentSessionsQueryDto = z.infer<
    typeof AnalyticAuthConcurrentSessionsQuerySchema
>;
