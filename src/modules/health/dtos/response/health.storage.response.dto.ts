import { z } from 'zod';
import { HealthResponseSchema } from '@modules/health/dtos/response/health.response.dto';
import {
    EnumHealthIndicatorStatus,
    EnumHealthStatus,
} from '@modules/health/enums/health.enum';

/** @public */
export const HealthStorageResponseSchema = HealthResponseSchema.extend({
    status: HealthResponseSchema.shape.status.meta({
        description:
            'Overall health status of the checked object storage indicators',
        examples: Object.values(EnumHealthStatus),
    }),
    info: HealthResponseSchema.shape.info.meta({
        description: 'object storage indicators that reported up or degraded',
        example: {
            storagePublic: { status: EnumHealthIndicatorStatus.up },
            storagePrivate: { status: EnumHealthIndicatorStatus.up },
        },
    }),
    error: HealthResponseSchema.shape.error.meta({
        description: 'object storage indicators that reported down',
        example: {
            storagePublic: { status: EnumHealthIndicatorStatus.down },
            storagePrivate: { status: EnumHealthIndicatorStatus.down },
        },
    }),
    details: HealthResponseSchema.shape.details.meta({
        description: 'Combined object storage indicator results for this check',
        example: {
            storagePublic: { status: EnumHealthIndicatorStatus.up },
            storagePrivate: { status: EnumHealthIndicatorStatus.up },
        },
    }),
});

/** @public */
export type HealthStorageResponseDto = z.infer<
    typeof HealthStorageResponseSchema
>;
