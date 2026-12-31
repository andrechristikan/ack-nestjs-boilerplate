import { z } from 'zod';

/** @public */
export const AnalyticSnapshotListQuerySchema = z.array(
    z.union([
        z.object({
            computedAt: z.date(),
            total: z.number(),
            id: z.string(),
            data: z.json(),
        }),
        z.object({ computedAt: z.date(), total: z.number(), id: z.null() }),
    ])
);

/** @public */
export type AnalyticSnapshotListQueryDto = z.infer<
    typeof AnalyticSnapshotListQuerySchema
>;
