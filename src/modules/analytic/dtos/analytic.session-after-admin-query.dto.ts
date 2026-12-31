import type { IAnalyticSessionAfterAdmin } from '@modules/analytic/interfaces/analytic.interface';
import { z } from 'zod';

/** @public */
export const AnalyticSessionAfterAdminQuerySchema = z.array(
    z.object({
        userId: z.string(),
        revokedAt: z.date(),
        loginAt: z.date(),
    })
) satisfies z.ZodType<IAnalyticSessionAfterAdmin[]>;

/** @public */
export type AnalyticSessionAfterAdminQueryDto = z.infer<
    typeof AnalyticSessionAfterAdminQuerySchema
>;
