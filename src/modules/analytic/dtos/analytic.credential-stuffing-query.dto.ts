import type { IAnalyticCredentialStuffing } from '@modules/analytic/interfaces/analytic.interface';
import { z } from 'zod';

/** @public */
export const AnalyticCredentialStuffingQuerySchema = z.array(
    z.object({
        ipAddress: z.string(),
        uniqueUsers: z.number(),
        failCount: z.number(),
    })
) satisfies z.ZodType<IAnalyticCredentialStuffing[]>;

/** @public */
export type AnalyticCredentialStuffingQueryDto = z.infer<
    typeof AnalyticCredentialStuffingQuerySchema
>;
