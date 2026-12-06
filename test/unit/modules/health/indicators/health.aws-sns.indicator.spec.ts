import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AwsSnsService } from '@common/aws/services/aws.sns.service';
import { HealthIndicatorService } from '@nestjs/terminus';
import { HealthAwsSnsIndicator } from '@modules/health/indicators/health.aws-sns.indicator';
import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';

describe('HealthAwsSnsIndicator', () => {
    const awsSnsService: MockProxy<AwsSnsService> = mock<AwsSnsService>();
    const healthIndicatorService: MockProxy<HealthIndicatorService> =
        mock<HealthIndicatorService>();
    const session = { up: vi.fn(), down: vi.fn() };

    let indicator: HealthAwsSnsIndicator;

    beforeEach(async () => {
        healthIndicatorService.check.mockReturnValue(session as never);
        awsSnsService.isInitialized.mockReturnValue(true);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                HealthAwsSnsIndicator,
                { provide: AwsSnsService, useValue: awsSnsService },
                {
                    provide: HealthIndicatorService,
                    useValue: healthIndicatorService,
                },
            ],
        }).compile();

        indicator = module.get(HealthAwsSnsIndicator);
    });

    describe('isHealthy', () => {
        it('reports down with "SNS is not configured" when uninitialized', async () => {
            awsSnsService.isInitialized.mockReturnValue(false);
            session.down.mockReturnValue({ sns: { status: 'down' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.sns
            );

            expect(result).toEqual({ sns: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith('SNS is not configured');
            expect(awsSnsService.checkConnection).not.toHaveBeenCalled();
        });

        it('reports up when the connection check resolves true', async () => {
            awsSnsService.checkConnection.mockResolvedValue(true);
            session.up.mockReturnValue({ ses: { status: 'up' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.sns
            );

            expect(result).toEqual({ ses: { status: 'up' } });
            expect(healthIndicatorService.check).toHaveBeenCalledWith('sns');
            expect(session.up).toHaveBeenCalledWith();
        });

        it('reports down when the connection check resolves false', async () => {
            awsSnsService.checkConnection.mockResolvedValue(false);
            session.down.mockReturnValue({ ses: { status: 'down' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.sns
            );

            expect(result).toEqual({ ses: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith(
                'AWS SNS connection failed'
            );
        });

        it('reports down with a fixed message when the connection check throws an Error', async () => {
            awsSnsService.checkConnection.mockRejectedValue(
                new Error('SNS unreachable')
            );
            session.down.mockReturnValue({ ses: { status: 'down' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.sns
            );

            expect(result).toEqual({ ses: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith(
                'AWS SNS connection failed'
            );
        });

        it('reports down with the same fixed message when a non-Error is thrown', async () => {
            awsSnsService.checkConnection.mockRejectedValue('not-an-error');
            session.down.mockReturnValue({ ses: { status: 'down' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.sns
            );

            expect(result).toEqual({ ses: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith(
                'AWS SNS connection failed'
            );
        });
    });
});
