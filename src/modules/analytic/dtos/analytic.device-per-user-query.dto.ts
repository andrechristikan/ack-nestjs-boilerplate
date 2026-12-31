import { z } from 'zod';

/** @public */
export const AnalyticDevicePerUserQuerySchema = z.array(
    z.object({ bucket: z.number(), count: z.number() })
);

/** @public */
export type AnalyticDevicePerUserQueryDto = z.infer<
    typeof AnalyticDevicePerUserQuerySchema
>;
