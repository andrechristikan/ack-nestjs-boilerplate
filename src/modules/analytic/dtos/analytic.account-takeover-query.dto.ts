import { z } from 'zod';

/** @public */
export const AnalyticAccountTakeoverQuerySchema = z.array(
    z.object({ userId: z.string(), passwordChangedAt: z.date() })
);

/** @public */
export type AnalyticAccountTakeoverQueryDto = z.infer<
    typeof AnalyticAccountTakeoverQuerySchema
>;
