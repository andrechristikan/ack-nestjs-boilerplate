import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import {
    EnumPasswordHistoryType,
    EnumStorageVisibility,
} from '@generated/prisma-client/client';
import type { IPasswordHistoryList } from '@modules/password-history/interfaces/password-history.interface';
import { buildUser } from '@test/unit/helpers/test.unit.request.helper';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { Test } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import {
    EnumPaginationOrderDirectionType,
    EnumPaginationType,
} from '@common/pagination/enums/pagination.enum';
import type { IPaginationQueryOffsetParams } from '@common/pagination/interfaces/pagination.interface';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { PasswordHistoryService } from '@modules/password-history/services/password-history.service';
import type { PasswordHistoryAdminListRequestDto } from '@modules/password-history/dtos/request/password-history.admin-list.request.dto';
import { PasswordHistoryGetListOffsetByAdminUseCase } from '@modules/password-history/use-cases/password-history.get-list-offset-by-admin.use-case';

describe('PasswordHistoryGetListOffsetByAdminUseCase', () => {
    const passwordHistoryService: MockProxy<PasswordHistoryService> =
        mock<PasswordHistoryService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();
    const offsetParams: IPaginationQueryOffsetParams = {
        skip: 0,
        limit: 20,
        orderBy: [{ createdAt: EnumPaginationOrderDirectionType.desc }],
    };
    const storePatch = {
        page: 1,
        perPage: 20,
        orderBy: 'latest',
        availableSearch: [],
        availableOrderBy: ['latest', 'recentlyExpired'],
    };
    const offsetPage = {
        type: EnumPaginationType.offset as const,
        count: 0,
        perPage: 20,
        page: 1,
        totalPage: 1,
        hasNext: false,
        hasPrevious: false,
        data: [],
    };
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
    let useCase: PasswordHistoryGetListOffsetByAdminUseCase;

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                PasswordHistoryGetListOffsetByAdminUseCase,
                {
                    provide: PasswordHistoryService,
                    useValue: passwordHistoryService,
                },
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
        useCase = module.get(PasswordHistoryGetListOffsetByAdminUseCase);
    });

    describe('execute', () => {
        const query: PasswordHistoryAdminListRequestDto = {
            page: 1,
            perPage: 20,
        };

        it('resolves nested photos and preserves null photos and pagination', async () => {
            const photo = {
                key: 'users/user-id/profile/photo.png',
                visibility: EnumStorageVisibility.public,
                contentType: 'image/png',
                size: 128,
                etag: null,
            };
            const resolved = {
                key: photo.key,
                visibility: photo.visibility,
                contentType: photo.contentType,
                url: 'https://storage.example.com/users/user-id/profile/photo.png',
            };
            const row: IPasswordHistoryList = {
                id: 'history-id',
                userId: 'user-id',
                type: EnumPasswordHistoryType.admin,
                expiredAt: new Date('2026-01-01T00:00:00.000Z'),
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
                createdBy: 'user-id',
                user: { ...buildUser('user-id', 'user-id@example.com'), photo },
            };
            const withoutPhoto = {
                ...row,
                id: 'history-without-photo',
                user: { ...row.user, photo: null },
            };
            passwordHistoryService.getListOffsetByAdmin.mockResolvedValue({
                ...offsetPage,
                data: [row, withoutPhoto],
            });
            objectStorageService.toAssetResponse
                .mockReturnValueOnce(resolved)
                .mockReturnValueOnce(null);

            const result = await useCase.execute('user-id', query);

            expect(result).toEqual({
                ...offsetPage,
                data: [
                    { ...row, user: { ...row.user, photo: resolved } },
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

        it('merges the pagination store patch and returns the domain page', async () => {
            passwordHistoryService.getListOffsetByAdmin.mockResolvedValue(
                offsetPage
            );

            const result = await useCase.execute('user-id', query);

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                storePatch
            );
            expect(
                passwordHistoryService.getListOffsetByAdmin
            ).toHaveBeenCalledWith('user-id', offsetParams);
            expect(result).toEqual(offsetPage);
        });
    });
});
