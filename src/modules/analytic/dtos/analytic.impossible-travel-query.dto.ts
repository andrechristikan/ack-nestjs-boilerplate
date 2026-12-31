import { z } from 'zod';

/** @public */
export const AnalyticImpossibleTravelQuerySchema = z.array(
    z.object({
        userId: z.string(),
        fromSessionId: z.string(),
        toSessionId: z.string(),
        distanceKm: z.number(),
        deltaMs: z.number(),
        occurredAt: z.date(),
    })
);

/** @public */
export type AnalyticImpossibleTravelQueryDto = z.infer<
    typeof AnalyticImpossibleTravelQuerySchema
>;
