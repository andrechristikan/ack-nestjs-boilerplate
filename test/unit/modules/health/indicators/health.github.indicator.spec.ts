import { HealthIndicatorService } from '@nestjs/terminus';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { createHealthGithubIndicator } from '@test/unit/helpers/test.unit.health.helper';
import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';

describe('HealthGithubIndicator', () => {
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
                { clientId: null, clientSecret: 'github-client-secret' },
            ],
            [
                'the client secret is null',
                { clientId: 'github-client-id', clientSecret: null },
            ],
            ['both keys are null', { clientId: null, clientSecret: null }],
        ])(
            'reports down as not configured when %s',
            async (_label, { clientId, clientSecret }) => {
                const configService = buildConfigService({
                    'auth.social.github.clientId': clientId,
                    'auth.social.github.clientSecret': clientSecret,
                });
                const indicator = await createHealthGithubIndicator(
                    configService,
                    healthIndicatorService
                );
                session.down.mockReturnValue({ github: { status: 'down' } });

                const result = await indicator.isHealthy(
                    EnumHealthIndicatorKey.github
                );

                expect(result).toEqual({ github: { status: 'down' } });
                expect(healthIndicatorService.check).toHaveBeenCalledWith(
                    'github'
                );
                expect(session.down).toHaveBeenCalledWith(
                    'GitHub is not configured'
                );
            }
        );

        it('reports up when both keys are set', async () => {
            const configService = buildConfigService({
                'auth.social.github.clientId': 'github-client-id',
                'auth.social.github.clientSecret': 'github-client-secret',
            });
            const indicator = await createHealthGithubIndicator(
                configService,
                healthIndicatorService
            );
            session.up.mockReturnValue({ github: { status: 'up' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.github
            );

            expect(result).toEqual({ github: { status: 'up' } });
            expect(session.up).toHaveBeenCalledWith();
        });
    });
});
