import { HealthInstanceResponseSchema } from '@modules/health/dtos/response/health.instance.response.dto';
import {
    EnumHealthIndicatorStatus,
    EnumHealthStatus,
} from '@modules/health/enums/health.enum';

describe('HealthInstanceResponseSchema', () => {
    const payload = {
        status: EnumHealthStatus.ok,
        info: {
            memoryRss: { status: 'up' },
            memoryHeap: { status: 'up' },
            storage: { status: 'up' },
        },
        error: {},
        details: {
            memoryRss: { status: 'up' },
            memoryHeap: { status: 'up' },
            storage: { status: 'up' },
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = HealthInstanceResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = HealthInstanceResponseSchema.parse({
            ...payload,
            extra: 'unexpected',
        });

        expect(result).toEqual(payload);
    });

    it('parses a payload with info and error omitted', () => {
        const { info: _info, error: _error, ...withoutOptional } = payload;

        const result = HealthInstanceResponseSchema.parse(withoutOptional);

        expect(result).toEqual(withoutOptional);
    });

    it('rejects an invalid status value', () => {
        const result = HealthInstanceResponseSchema.safeParse({
            ...payload,
            status: 'invalid',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['status'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a missing details field', () => {
        const { details: _details, ...withoutDetails } = payload;

        const result = HealthInstanceResponseSchema.safeParse(withoutDetails);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['details'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(HealthInstanceResponseSchema.shape.status.meta()).toEqual({
            description:
                'Overall health status of the checked instance indicators',
            examples: Object.values(EnumHealthStatus),
        });
        expect(HealthInstanceResponseSchema.shape.info.meta()).toEqual({
            description: 'Instance indicators that reported up or degraded',
            example: {
                memoryRss: { status: EnumHealthIndicatorStatus.up },
                memoryHeap: { status: EnumHealthIndicatorStatus.up },
                storage: { status: EnumHealthIndicatorStatus.up },
            },
        });
        expect(HealthInstanceResponseSchema.shape.error.meta()).toEqual({
            description: 'Instance indicators that reported down',
            example: {
                memoryRss: { status: EnumHealthIndicatorStatus.down },
                memoryHeap: { status: EnumHealthIndicatorStatus.down },
                storage: { status: EnumHealthIndicatorStatus.down },
            },
        });
        expect(HealthInstanceResponseSchema.shape.details.meta()).toEqual({
            description: 'Combined instance indicator results for this check',
            example: {
                memoryRss: { status: EnumHealthIndicatorStatus.up },
                memoryHeap: { status: EnumHealthIndicatorStatus.up },
                storage: { status: EnumHealthIndicatorStatus.up },
            },
        });
    });
});
