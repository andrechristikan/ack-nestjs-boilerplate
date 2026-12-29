import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    EnumNotificationChannel,
    EnumNotificationType,
} from '@generated/prisma-client/client';
import type { NotificationUserSetting } from '@generated/prisma-client/client';
import type { NotificationUserSettingListRequestDto } from '@modules/notification/dtos/request/notification.user-setting-list.request.dto';
import { NotificationService } from '@modules/notification/services/notification.service';
import { NotificationGetListUserSettingUseCase } from '@modules/notification/use-cases/notification.get-list-user-setting.use-case';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import {
    buildUser,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('NotificationGetListUserSettingUseCase', () => {
    const notificationService: MockProxy<NotificationService> =
        mock<NotificationService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();
    const userContext = buildUserContext(
        buildUser('user-id', 'user@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    const setting: NotificationUserSetting = {
        id: 'setting-id',
        userId: 'user-id',
        channel: EnumNotificationChannel.email,
        type: EnumNotificationType.userActivity,
        isActive: true,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: 'user-id',
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedBy: null,
    };
    const page: IResponsePaginationReturn<NotificationUserSetting> = {
        type: EnumPaginationType.cursor,
        perPage: 20,
        hasNext: false,
        data: [setting],
    };
    let useCase: NotificationGetListUserSettingUseCase;

    beforeEach(async () => {
        notificationService.getListUserSetting.mockResolvedValue(page);
        const module = await Test.createTestingModule({
            providers: [
                NotificationGetListUserSettingUseCase,
                { provide: NotificationService, useValue: notificationService },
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
        useCase = module.get(NotificationGetListUserSettingUseCase);
    });

    describe('execute', () => {
        const query: NotificationUserSettingListRequestDto = {};

        it('asks for the first page of the caller with the latest preset under the list scope', async () => {
            await useCase.execute(authContext, query);

            expect(notificationService.getListUserSetting).toHaveBeenCalledWith(
                'user-id',
                {
                    limit: 20,
                    orderBy: [{ createdAt: 'desc' }],
                    fingerprint: '72fe386225d42615',
                }
            );
        });

        it('merges the pagination store patch and returns the page with its metadata', async () => {
            const result = await useCase.execute(authContext, query);

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                {
                    perPage: 20,
                    orderBy: 'latest',
                    availableSearch: [],
                    availableOrderBy: ['latest'],
                }
            );
            expect(result).toEqual(page);
        });
    });
});
