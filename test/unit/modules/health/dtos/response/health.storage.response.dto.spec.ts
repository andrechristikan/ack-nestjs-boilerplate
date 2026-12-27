import { HealthStorageResponseSchema } from '@modules/health/dtos/response/health.storage.response.dto';
import {
    EnumHealthIndicatorStatus,
    EnumHealthStatus,
} from '@modules/health/enums/health.enum';

describe('HealthStorageResponseSchema', () => {
    const payload = {
        status: EnumHealthStatus.ok,
        info: {
            storagePublic: { status: 'up' },
            storagePrivate: { status: 'up' },
        },
        error: {},
        details: {
            storagePublic: { status: 'up' },
            storagePrivate: { status: 'up' },
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = HealthStorageResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = HealthStorageResponseSchema.parse({
            ...payload,
            extra: 'unexpected',
        });

        expect(result).toEqual(payload);
    });

    it('parses a payload with info and error omitted', () => {
        const { info: _info, error: _error, ...withoutOptional } = payload;

        const result = HealthStorageResponseSchema.parse(withoutOptional);

        expect(result).toEqual(withoutOptional);
    });

    it('rejects an invalid status value', () => {
        const result = HealthStorageResponseSchema.safeParse({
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

        const result = HealthStorageResponseSchema.safeParse(withoutDetails);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['details'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(HealthStorageResponseSchema.shape.status.meta()).toEqual({
            description:
                'Overall health status of the checked object storage indicators',
            examples: Object.values(EnumHealthStatus),
        });
        expect(HealthStorageResponseSchema.shape.info.meta()).toEqual({
            description:
                'object storage indicators that reported up or degraded',
            example: {
                storagePublic: { status: EnumHealthIndicatorStatus.up },
                storagePrivate: { status: EnumHealthIndicatorStatus.up },
            },
        });
        expect(HealthStorageResponseSchema.shape.error.meta()).toEqual({
            description: 'object storage indicators that reported down',
            example: {
                storagePublic: { status: EnumHealthIndicatorStatus.down },
                storagePrivate: { status: EnumHealthIndicatorStatus.down },
            },
        });
        expect(HealthStorageResponseSchema.shape.details.meta()).toEqual({
            description:
                'Combined object storage indicator results for this check',
            example: {
                storagePublic: { status: EnumHealthIndicatorStatus.up },
                storagePrivate: { status: EnumHealthIndicatorStatus.up },
            },
        });
    });
});
