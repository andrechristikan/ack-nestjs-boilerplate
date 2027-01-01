import { EnumDevicePlatform } from '@generated/prisma-client/client';
import { z } from 'zod';

/** @public */
export const AnalyticDevicePlatformPipelineSchema = z.array(
    z.object({
        _id: z.enum(EnumDevicePlatform),
        count: z.number(),
    })
);

/** @public */
export type AnalyticDevicePlatformPipelineDto = z.infer<
    typeof AnalyticDevicePlatformPipelineSchema
>;
