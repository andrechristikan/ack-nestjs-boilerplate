import type { IAnalyticGroupCount } from '@modules/analytic/interfaces/analytic.interface';
import { z } from 'zod';

/** @public */
export const AnalyticAuthSessionsGroupQuerySchema = z.array(
    z.object({ key: z.string().nullable(), count: z.number() })
) satisfies z.ZodType<IAnalyticGroupCount[]>;

/** @public */
export type AnalyticAuthSessionsGroupQueryDto = z.infer<
    typeof AnalyticAuthSessionsGroupQuerySchema
>;
