import { CacheService } from '@common/cache/services/cache.service';
import { AnalyticCache } from '@modules/analytic/caches/analytic.cache';
import { EnumAnalyticDashboardMetric } from '@modules/analytic/enums/analytic.enum';
import { AnalyticProjectRepository } from '@modules/analytic/repositories/analytic.project.repository';
import { AnalyticProjectService } from '@modules/analytic/services/analytic.project.service';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AnalyticProjectCreationCacheSchema } from '@modules/analytic/dtos/analytic.project-creation-cache.dto';

describe('AnalyticProjectService', () => {
    const dashboardTtlInMs = 1800000;
    const perWorkspaceLimit = 100;
    const analyticCache: MockProxy<AnalyticCache> = mock<AnalyticCache>({
        dashboardTtlInMs,
    });
    const cacheService: MockProxy<CacheService> = mock<CacheService>();
    const analyticProjectRepository: MockProxy<AnalyticProjectRepository> =
        mock<AnalyticProjectRepository>();

    const startDate: Date = new Date('2026-01-01T00:00:00.000Z');
    const endDate: Date = new Date('2026-02-01T00:00:00.000Z');
    const startToken = '2026-01-01T00:00:00.000Z';
    const endToken = '2026-02-01T00:00:00.000Z';
    const cachedValue = { count: 99 };

    let service: AnalyticProjectService;

    beforeEach(async () => {
        analyticCache.buildAnalyticDashboardKey.mockImplementation(
            (metric, start, end) =>
                `${metric}:${start?.toISOString() ?? '_'}:${end?.toISOString() ?? '_'}`
        );
        cacheService.readThrough.mockImplementation(
            async (_key, _schema, _ttlInMs, loader) => loader()
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AnalyticProjectService,
                { provide: AnalyticCache, useValue: analyticCache },
                { provide: CacheService, useValue: cacheService },
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        ...TestUnitKitConfigValues,
                        'analytic.project.perWorkspaceLimit': perWorkspaceLimit,
                    }),
                },
                ...TestUnitKitProviders,
                {
                    provide: AnalyticProjectRepository,
                    useValue: analyticProjectRepository,
                },
            ],
        }).compile();

        service = module.get(AnalyticProjectService);
    });

    describe('getProjectCreation', () => {
        it('passes the range and the configured limit to one repository method', async () => {
            const creation = {
                created: 2,
                perWorkspace: [{ workspaceId: 'workspace-1', count: 2 }],
            };
            analyticProjectRepository.findCreation.mockResolvedValue(creation);

            const result = await service.getProjectCreation(startDate, endDate);

            expect(result).toBe(creation);
            expect(
                analyticProjectRepository.findCreation
            ).toHaveBeenCalledTimes(1);
            expect(analyticProjectRepository.findCreation).toHaveBeenCalledWith(
                startDate,
                endDate,
                perWorkspaceLimit
            );
        });

        it('reads through with the dashboard key, AnalyticProjectCreationCacheSchema, and the dashboard TTL', async () => {
            cacheService.readThrough.mockResolvedValue(cachedValue);

            await service.getProjectCreation(startDate, endDate);

            expect(cacheService.readThrough).toHaveBeenCalledWith(
                `${EnumAnalyticDashboardMetric.projectCreation}:${startToken}:${endToken}`,
                AnalyticProjectCreationCacheSchema,
                dashboardTtlInMs,
                expect.any(Function)
            );
        });
    });
});
