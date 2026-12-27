import { HealthThirdPartyResponseSchema } from '@modules/health/dtos/response/health.third-party.response.dto';
import {
    EnumHealthIndicatorStatus,
    EnumHealthStatus,
} from '@modules/health/enums/health.enum';

describe('HealthThirdPartyResponseSchema', () => {
    const payload = {
        status: EnumHealthStatus.ok,
        info: {
            sentry: { status: 'up' },
            firebase: { status: 'up' },
            google: { status: 'up' },
            github: { status: 'up' },
            jwksAccessToken: { status: 'up' },
            jwksRefreshToken: { status: 'up' },
        },
        error: {},
        details: {
            sentry: { status: 'up' },
            firebase: { status: 'up' },
            google: { status: 'up' },
            github: { status: 'up' },
            jwksAccessToken: { status: 'up' },
            jwksRefreshToken: { status: 'up' },
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = HealthThirdPartyResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = HealthThirdPartyResponseSchema.parse({
            ...payload,
            extra: 'unexpected',
        });

        expect(result).toEqual(payload);
    });

    it('parses a payload with info and error omitted', () => {
        const { info: _info, error: _error, ...withoutOptional } = payload;

        const result = HealthThirdPartyResponseSchema.parse(withoutOptional);

        expect(result).toEqual(withoutOptional);
    });

    it('rejects an invalid status value', () => {
        const result = HealthThirdPartyResponseSchema.safeParse({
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

        const result = HealthThirdPartyResponseSchema.safeParse(withoutDetails);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['details'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(HealthThirdPartyResponseSchema.shape.status.meta()).toEqual({
            description:
                'Overall health status of the checked third-party indicators',
            examples: Object.values(EnumHealthStatus),
        });
        expect(HealthThirdPartyResponseSchema.shape.info.meta()).toEqual({
            description: 'Third-party indicators that reported up or degraded',
            example: {
                sentry: { status: EnumHealthIndicatorStatus.up },
                firebase: { status: EnumHealthIndicatorStatus.up },
                google: { status: EnumHealthIndicatorStatus.up },
                github: { status: EnumHealthIndicatorStatus.up },
                jwksAccessToken: { status: EnumHealthIndicatorStatus.up },
                jwksRefreshToken: { status: EnumHealthIndicatorStatus.up },
            },
        });
        expect(HealthThirdPartyResponseSchema.shape.error.meta()).toEqual({
            description: 'Third-party indicators that reported down',
            example: {
                sentry: { status: EnumHealthIndicatorStatus.down },
                firebase: { status: EnumHealthIndicatorStatus.down },
                google: { status: EnumHealthIndicatorStatus.down },
                github: { status: EnumHealthIndicatorStatus.down },
                jwksAccessToken: { status: EnumHealthIndicatorStatus.down },
                jwksRefreshToken: { status: EnumHealthIndicatorStatus.down },
            },
        });
        expect(HealthThirdPartyResponseSchema.shape.details.meta()).toEqual({
            description:
                'Combined third-party indicator results for this check',
            example: {
                sentry: { status: EnumHealthIndicatorStatus.up },
                firebase: { status: EnumHealthIndicatorStatus.up },
                google: { status: EnumHealthIndicatorStatus.up },
                github: { status: EnumHealthIndicatorStatus.up },
                jwksAccessToken: { status: EnumHealthIndicatorStatus.up },
                jwksRefreshToken: { status: EnumHealthIndicatorStatus.up },
            },
        });
    });
});
