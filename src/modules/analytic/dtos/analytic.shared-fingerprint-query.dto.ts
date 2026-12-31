import type { IAnalyticSharedFingerprint } from '@modules/analytic/interfaces/analytic.interface';
import { z } from 'zod';

/** @public */
export const AnalyticSharedFingerprintQuerySchema = z.array(
    z.object({
        fingerprint: z.string(),
        userCount: z.number(),
        userIds: z.array(z.string()),
    })
) satisfies z.ZodType<IAnalyticSharedFingerprint[]>;

/** @public */
export type AnalyticSharedFingerprintQueryDto = z.infer<
    typeof AnalyticSharedFingerprintQuerySchema
>;
