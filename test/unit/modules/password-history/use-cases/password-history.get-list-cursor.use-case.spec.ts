import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import {
    EnumPasswordHistoryType,
    EnumStorageVisibility,
} from '@generated/prisma-client/client';
import type { IPasswordHistoryList } from '@modules/password-history/interfaces/password-history.interface';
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
import type { IPaginationQueryCursorParams } from '@common/pagination/interfaces/pagination.interface';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { PasswordHistoryService } from '@modules/password-history/services/password-history.service';
import type { PasswordHistorySharedListRequestDto } from '@modules/password-history/dtos/request/password-history.shared-list.request.dto';
import { PasswordHistoryGetListCursorUseCase } from '@modules/password-history/use-cases/password-history.get-list-cursor.use-case';
import {
    buildUser,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('PasswordHistoryGetListCursorUseCase', () => {
    const passwordHistoryService: MockProxy<PasswordHistoryService> =
        mock<PasswordHistoryService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();
    const cursorParams: IPaginationQueryCursorParams = {
        fingerprint: '7a5a75d000adcf0b',
        limit: 20,
        orderBy: [{ createdAt: EnumPaginationOrderDirectionType.desc }],
    };
    const storePatch = {
        perPage: 20,
        orderBy: 'latest',
        availableSearch: [],
        availableOrderBy: ['latest'],
    };
    const cursorPage = {
        type: EnumPaginationType.cursor as const,
        perPage: 20,
        hasNext: false,
        data: [],
    };
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
    let useCase: PasswordHistoryGetListCursorUseCase;

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                PasswordHistoryGetListCursorUseCase,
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
        useCase = module.get(PasswordHistoryGetListCursorUseCase);
    });

    describe('execute', () => {
        const query: PasswordHistorySharedListRequestDto = { perPage: 20 };
        const userContext = buildUserContext(
            buildUser('user-id', 'user-id@example.com')
        );
        const authContext = buildAuthJwtAccessContext(userContext.user.id);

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
            passwordHistoryService.getListCursor.mockResolvedValue({
                ...cursorPage,
                data: [row, withoutPhoto],
            });
            objectStorageService.toAssetResponse
                .mockReturnValueOnce(resolved)
                .mockReturnValueOnce(null);

            const result = await useCase.execute(authContext, query);

            expect(result).toEqual({
                ...cursorPage,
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
            passwordHistoryService.getListCursor.mockResolvedValue(cursorPage);

            const result = await useCase.execute(authContext, query);

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                storePatch
            );
            expect(passwordHistoryService.getListCursor).toHaveBeenCalledWith(
                'user-id',
                cursorParams
            );
            expect(result).toEqual(cursorPage);
        });
    });
});
