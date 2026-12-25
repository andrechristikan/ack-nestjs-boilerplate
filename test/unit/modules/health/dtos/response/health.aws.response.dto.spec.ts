import { HealthAwsResponseSchema } from '@modules/health/dtos/response/health.aws.response.dto';
import {
    EnumHealthIndicatorStatus,
    EnumHealthStatus,
} from '@modules/health/enums/health.enum';

describe('HealthAwsResponseSchema', () => {
    const payload = {
        status: EnumHealthStatus.ok,
        info: {
            s3PublicBucket: { status: 'up' },
            s3PrivateBucket: { status: 'up' },
            ses: { status: 'up' },
        },
        error: {},
        details: {
            s3PublicBucket: { status: 'up' },
            s3PrivateBucket: { status: 'up' },
            ses: { status: 'up' },
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = HealthAwsResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = HealthAwsResponseSchema.parse({
            ...payload,
            extra: 'unexpected',
        });

        expect(result).toEqual(payload);
    });

    it('parses a payload with info and error omitted', () => {
        const { info: _info, error: _error, ...withoutOptional } = payload;

        const result = HealthAwsResponseSchema.parse(withoutOptional);

        expect(result).toEqual(withoutOptional);
    });

    it('rejects an invalid status value', () => {
        const result = HealthAwsResponseSchema.safeParse({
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

        const result = HealthAwsResponseSchema.safeParse(withoutDetails);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['details'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(HealthAwsResponseSchema.shape.status.meta()).toEqual({
            description: 'Overall health status of the checked AWS indicators',
            examples: Object.values(EnumHealthStatus),
        });
        expect(HealthAwsResponseSchema.shape.info.meta()).toEqual({
            description: 'AWS indicators that reported up or degraded',
            example: {
                s3PublicBucket: { status: EnumHealthIndicatorStatus.up },
                s3PrivateBucket: { status: EnumHealthIndicatorStatus.up },
                ses: { status: EnumHealthIndicatorStatus.up },
            },
        });
        expect(HealthAwsResponseSchema.shape.error.meta()).toEqual({
            description: 'AWS indicators that reported down',
            example: {
                s3PublicBucket: { status: EnumHealthIndicatorStatus.down },
                s3PrivateBucket: { status: EnumHealthIndicatorStatus.down },
                ses: { status: EnumHealthIndicatorStatus.down },
            },
        });
        expect(HealthAwsResponseSchema.shape.details.meta()).toEqual({
            description: 'Combined AWS indicator results for this check',
            example: {
                s3PublicBucket: { status: EnumHealthIndicatorStatus.up },
                s3PrivateBucket: { status: EnumHealthIndicatorStatus.up },
                ses: { status: EnumHealthIndicatorStatus.up },
            },
        });
    });
});
