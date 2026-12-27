import { buildActivityLog } from '@test/unit/helpers/test.unit.activity-log.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { ActivityLogAdminListRequestDto } from '@modules/activity-log/dtos/request/activity-log.admin-list.request.dto';
import { ActivityLogService } from '@modules/activity-log/services/activity-log.service';
import { ActivityLogGetListOffsetByApiKeyUseCase } from '@modules/activity-log/use-cases/activity-log.get-list-offset-by-api-key.use-case';

describe('ActivityLogGetListOffsetByApiKeyUseCase', () => {
    const activityLogService: MockProxy<ActivityLogService> =
        mock<ActivityLogService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();

    const params = {
        skip: 0,
        limit: 20,
        orderBy: [{ createdAt: 'desc' }],
    };
    const storePatch = {
        page: 1,
        perPage: 20,
        orderBy: 'latest',
        availableSearch: [],
        availableOrderBy: ['latest'],
    };
    const offsetQuery: ActivityLogAdminListRequestDto = {};
    const offsetPage = {
        type: EnumPaginationType.offset as const,
        count: 0,
        perPage: 20,
        hasNext: false,
        hasPrevious: false,
        page: 1,
        totalPage: 1,
        data: [],
    };

    let useCase: ActivityLogGetListOffsetByApiKeyUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ActivityLogGetListOffsetByApiKeyUseCase,
                { provide: ActivityLogService, useValue: activityLogService },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                {
                    provide: RequestStoreService,
                    useValue: requestStoreService,
                },
            ],
        }).compile();

        useCase = module.get(ActivityLogGetListOffsetByApiKeyUseCase);
    });

    describe('execute', () => {
        it('hands the unmasked rows to toViewList and returns its views with the pagination', async () => {
            const row = buildActivityLog('log-1', 'admin-1');
            const view = {
                ...row,
                description: 'view',
                user: { ...row.user, photo: null },
            };
            const page = { ...offsetPage, hasNext: true, data: [row] };
            activityLogService.getListOffsetByApiKey.mockResolvedValue(page);
            activityLogService.toViewList.mockReturnValue([view]);

            const result = await useCase.execute('api-key-1', offsetQuery);

            expect(activityLogService.toViewList).toHaveBeenCalledWith([row]);
            expect(result).toEqual({ ...page, data: [view] });
        });

        it('resolves offset pagination and returns the domain page', async () => {
            activityLogService.getListOffsetByApiKey.mockResolvedValue(
                offsetPage
            );
            activityLogService.toViewList.mockReturnValue([]);

            const result = await useCase.execute('api-key-1', offsetQuery);

            expect(result).toEqual(offsetPage);
            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                storePatch
            );
            expect(
                activityLogService.getListOffsetByApiKey
            ).toHaveBeenCalledWith('api-key-1', params);
        });
    });
});
