import { HealthIndicatorService } from '@nestjs/terminus';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { createHealthGoogleIndicator } from '@test/unit/helpers/test.unit.health.helper';
import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';

describe('HealthGoogleIndicator', () => {
    const healthIndicatorService: MockProxy<HealthIndicatorService> =
        mock<HealthIndicatorService>();
    const session = { up: vi.fn(), down: vi.fn() };

    beforeEach(() => {
        healthIndicatorService.check.mockReturnValue(session as never);
    });

    describe('isHealthy', () => {
        it.each([
            [
                'the client id is null',
                { clientId: null, clientSecret: 'google-client-secret' },
            ],
            [
                'the client secret is null',
                { clientId: 'google-client-id', clientSecret: null },
            ],
            ['both keys are null', { clientId: null, clientSecret: null }],
        ])(
            'reports down as not configured when %s',
            async (_label, { clientId, clientSecret }) => {
                const configService = buildConfigService({
                    'auth.social.google.clientId': clientId,
                    'auth.social.google.clientSecret': clientSecret,
                });
                const indicator = await createHealthGoogleIndicator(
                    configService,
                    healthIndicatorService
                );
                session.down.mockReturnValue({ google: { status: 'down' } });

                const result = await indicator.isHealthy(
                    EnumHealthIndicatorKey.google
                );

                expect(result).toEqual({ google: { status: 'down' } });
                expect(healthIndicatorService.check).toHaveBeenCalledWith(
                    'google'
                );
                expect(session.down).toHaveBeenCalledWith(
                    'Google is not configured'
                );
            }
        );

        it('reports up when both keys are set', async () => {
            const configService = buildConfigService({
                'auth.social.google.clientId': 'google-client-id',
                'auth.social.google.clientSecret': 'google-client-secret',
            });
            const indicator = await createHealthGoogleIndicator(
                configService,
                healthIndicatorService
            );
            session.up.mockReturnValue({ google: { status: 'up' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.google
            );

            expect(result).toEqual({ google: { status: 'up' } });
            expect(session.up).toHaveBeenCalledWith();
        });
    });
});
