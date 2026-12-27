import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { HealthIndicatorService } from '@nestjs/terminus';
import { HealthStorageIndicator } from '@modules/health/indicators/health.storage.indicator';
import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';

describe('HealthStorageIndicator', () => {
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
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
                    provide: StorageObjectService,
                    useValue: storageObjectService,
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
            storageObjectService.probe.mockResolvedValue();
            session.up.mockReturnValue({ storagePublic: { status: 'up' } });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.storagePublic,
                EnumStorageDisk.public
            );

            expect(result).toEqual({ storagePublic: { status: 'up' } });
            expect(healthIndicatorService.check).toHaveBeenCalledWith(
                'storagePublic'
            );
            expect(storageObjectService.probe).toHaveBeenCalledWith(
                EnumStorageDisk.public
            );
            expect(session.up).toHaveBeenCalledWith();
        });

        it('reports down with a fixed message and logs the cause once when the storage probe throws an Error', async () => {
            const cause = new Error('bucket unreachable');
            const logError = vi.spyOn(Logger.prototype, 'error');
            storageObjectService.probe.mockRejectedValue(cause);
            session.down.mockReturnValue({
                storagePrivate: { status: 'down' },
            });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.storagePrivate,
                EnumStorageDisk.private
            );

            expect(result).toEqual({ storagePrivate: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith(
                'Object storage check failed'
            );
            expect(logError).toHaveBeenCalledTimes(1);
            expect(logError).toHaveBeenCalledWith(
                cause,
                'Object storage health check failed'
            );
        });

        it('reports down with the same fixed message and logs the cause once when a non-Error is thrown', async () => {
            const logError = vi.spyOn(Logger.prototype, 'error');
            storageObjectService.probe.mockRejectedValue('not-an-error');
            session.down.mockReturnValue({
                storagePrivate: { status: 'down' },
            });

            const result = await indicator.isHealthy(
                EnumHealthIndicatorKey.storagePrivate,
                EnumStorageDisk.private
            );

            expect(result).toEqual({ storagePrivate: { status: 'down' } });
            expect(session.down).toHaveBeenCalledWith(
                'Object storage check failed'
            );
            expect(logError).toHaveBeenCalledTimes(1);
            expect(logError).toHaveBeenCalledWith(
                'not-an-error',
                'Object storage health check failed'
            );
        });
    });
});
