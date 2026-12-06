import { buildActivityLog } from '@test/unit/helpers/test.unit.activity-log.helper';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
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
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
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
        objectStorageService.toAssetResponse.mockReturnValue(null);
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ActivityLogGetListOffsetByApiKeyUseCase,
                { provide: ActivityLogService, useValue: activityLogService },
                {
                    provide: ObjectStorageService,
                    useValue: objectStorageService,
                },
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
        it('resolves nested user photos and keeps null photos and pagination', async () => {
            const base = buildActivityLog('log-photo', 'user-1');
            const photo = {
                key: 'users/photo.png',
                visibility: EnumStorageVisibility.public,
                contentType: 'image/png',
                size: 64,
                etag: null,
            };
            const resolvedPhoto = {
                key: photo.key,
                visibility: photo.visibility,
                contentType: photo.contentType,
                url: 'https://cdn.example.com/users/photo.png',
            };
            const withPhoto = { ...base, user: { ...base.user, photo } };
            const withoutPhoto = buildActivityLog('log-null', 'user-1');
            const page = {
                ...offsetPage,
                hasNext: true,
                data: [withPhoto, withoutPhoto],
            };
            activityLogService.getListOffsetByApiKey.mockResolvedValue(page);
            objectStorageService.toAssetResponse
                .mockReturnValueOnce(resolvedPhoto)
                .mockReturnValueOnce(null);

            const result = await useCase.execute('api-key-1', offsetQuery);

            expect(result).toEqual({
                ...page,
                data: [
                    {
                        ...withPhoto,
                        user: { ...withPhoto.user, photo: resolvedPhoto },
                    },
                    withoutPhoto,
                ],
            });
            expect(
                objectStorageService.toAssetResponse
            ).toHaveBeenNthCalledWith(1, photo);
            expect(
                objectStorageService.toAssetResponse
            ).toHaveBeenNthCalledWith(2, null);
        });

        it('resolves offset pagination and returns the domain page', async () => {
            activityLogService.getListOffsetByApiKey.mockResolvedValue(
                offsetPage
            );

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
