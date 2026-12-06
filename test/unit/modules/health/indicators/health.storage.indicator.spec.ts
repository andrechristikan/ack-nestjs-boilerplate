import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { HealthIndicatorService } from '@nestjs/terminus';
import { HealthStorageIndicator } from '@modules/health/indicators/health.storage.indicator';
import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';

describe('HealthStorageIndicator', () => {
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
    const healthIndicatorService: MockProxy<HealthIndicatorService> =
        mock<HealthIndicatorService>();
    const session = { up: vi.fn(), down: vi.fn() };

    let indicator: HealthStorageIndicator;

    beforeEach(async () => {
        healthIndicatorService.check.mockReturnValue(session as never);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                HealthStorageIndicator,
                {
                    provide: ObjectStorageService,
                    useValue: objectStorageService,
                },
                {
                    provide: HealthIndicatorService,
                    useValue: healthIndicatorService,
                },
            ],
        }).compile();

        indicator = module.get(HealthStorageIndicator);
    });

    describe('isHealthy', () => {
        it('reports up when the storage probe resolves', async () => {
            objectStorageService.probe.mockResolvedValue();
            session.up.mockReturnValue({ storagePublic: { status: 'up' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.storagePublic,
                EnumStorageVisibility.public
            );

            expect(result).toEqual({ storagePublic: { status: 'up' } });
            expect(healthIndicatorService.check).toHaveBeenCalledWith(
                'storagePublic'
            );
            expect(objectStorageService.probe).toHaveBeenCalledWith(
                EnumStorageVisibility.public
            );
            expect(session.up).toHaveBeenCalledWith();
        });

        it('reports down with a fixed message when the storage probe throws an Error', async () => {
            objectStorageService.probe.mockRejectedValue(
                new Error('bucket unreachable')
            );
            session.down.mockReturnValue({
                storagePrivate: { status: 'down' },
            });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.storagePrivate,
                EnumStorageVisibility.private
            );

            expect(result).toEqual({ storagePrivate: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith(
                'Object storage check failed'
            );
        });

        it('reports down with the same fixed message when a non-Error is thrown', async () => {
            objectStorageService.probe.mockRejectedValue('not-an-error');
            session.down.mockReturnValue({
                storagePrivate: { status: 'down' },
            });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.storagePrivate,
                EnumStorageVisibility.private
            );

            expect(result).toEqual({ storagePrivate: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith(
                'Object storage check failed'
            );
        });
    });
});
