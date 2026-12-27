import { z } from 'zod';
import { HealthIndicatorResultPartialSchema } from '@modules/health/dtos/health.indicator-result-partial.dto';
import { HealthIndicatorResultSchema } from '@modules/health/dtos/health.indicator-result.dto';
import {
    EnumHealthIndicatorStatus,
    EnumHealthStatus,
} from '@modules/health/enums/health.enum';

/** @public */
export const HealthResponseSchema = z.object({
    status: z.enum(EnumHealthStatus).meta({
        description: 'Overall health status of the checked indicators',
        examples: Object.values(EnumHealthStatus),
    }),
    info: HealthIndicatorResultPartialSchema.optional().meta({
        description: 'Indicators that reported up or degraded',
        example: { database: { status: EnumHealthIndicatorStatus.up } },
    }),
    error: HealthIndicatorResultPartialSchema.optional().meta({
        description: 'Indicators that reported down',
        example: { database: { status: EnumHealthIndicatorStatus.down } },
    }),
    details: HealthIndicatorResultSchema.meta({
        description: 'Combined indicator results for this check',
        example: { database: { status: EnumHealthIndicatorStatus.up } },
    }),
});

/** @public */
export type HealthResponseDto = z.infer<typeof HealthResponseSchema>;
