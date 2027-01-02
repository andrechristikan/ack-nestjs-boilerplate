import { HealthResponseSchema } from '@modules/health/dtos/response/health.response.dto';
import {
    EnumHealthIndicatorStatus,
    EnumHealthStatus,
} from '@modules/health/enums/health.enum';

describe('HealthResponseSchema', () => {
    const payload = {
        status: EnumHealthStatus.ok,
        info: { database: { status: 'up' } },
        error: {},
        details: { database: { status: 'up' } },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = HealthResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = HealthResponseSchema.parse({
            ...payload,
            extra: 'unexpected',
        });

        expect(result).toEqual(payload);
    });

    it('parses a payload with info and error omitted', () => {
        const { info: _info, error: _error, ...withoutOptional } = payload;

        const result = HealthResponseSchema.parse(withoutOptional);

        expect(result).toEqual(withoutOptional);
    });

    it('rejects an invalid status value', () => {
        const result = HealthResponseSchema.safeParse({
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

        const result = HealthResponseSchema.safeParse(withoutDetails);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['details'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(HealthResponseSchema.shape.status.meta()).toEqual({
            description: 'Overall health status of the checked indicators',
            examples: Object.values(EnumHealthStatus),
        });
        expect(HealthResponseSchema.shape.info.meta()).toEqual({
            description: 'Indicators that reported up or degraded',
            example: { database: { status: EnumHealthIndicatorStatus.up } },
        });
        expect(HealthResponseSchema.shape.error.meta()).toEqual({
            description: 'Indicators that reported down',
            example: { database: { status: EnumHealthIndicatorStatus.down } },
        });
        expect(HealthResponseSchema.shape.details.meta()).toEqual({
            description: 'Combined indicator results for this check',
            example: { database: { status: EnumHealthIndicatorStatus.up } },
        });
    });
});
