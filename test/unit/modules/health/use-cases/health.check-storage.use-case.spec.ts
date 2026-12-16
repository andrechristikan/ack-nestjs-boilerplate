import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { HealthCheckResult } from '@nestjs/terminus';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { EnumHealthStatus } from '@modules/health/enums/health.enum';
import { HealthService } from '@modules/health/services/health.service';
import { HealthUtil } from '@modules/health/utils/health.util';
import { HealthCheckStorageUseCase } from '@modules/health/use-cases/health.check-storage.use-case';

describe('HealthCheckStorageUseCase', () => {
    const healthService: MockProxy<HealthService> = mock<HealthService>();

    const healthCheckResult: HealthCheckResult = {
        status: 'ok',
        info: { database: { status: 'up' } },
        error: {},
        details: { database: { status: 'up' } },
    };
    const envelope = {
        data: {
            status: EnumHealthStatus.ok,
            info: healthCheckResult.info,
            error: healthCheckResult.error,
            details: healthCheckResult.details,
        },
    };

    let useCase: HealthCheckStorageUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                HealthCheckStorageUseCase,
                { provide: HealthService, useValue: healthService },
                HealthUtil,
            ],
        }).compile();

        useCase = module.get(HealthCheckStorageUseCase);
    });

    describe('execute', () => {
        it('wraps the storage health check result in the response envelope', async () => {
            healthService.checkStorage.mockResolvedValue(healthCheckResult);

            const result = await useCase.execute();

            expect(result).toEqual(envelope);
            expect(healthService.checkStorage).toHaveBeenCalledWith();
        });

        it('lets a domain error propagate unchanged', async () => {
            const error = new AppUnknownException(new Error('crashed'));
            healthService.checkStorage.mockRejectedValue(error);

            await expect(useCase.execute()).rejects.toBe(error);
        });
    });
});
