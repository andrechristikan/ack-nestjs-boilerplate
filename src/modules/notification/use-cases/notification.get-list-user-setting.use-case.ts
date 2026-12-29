import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    NotificationUserSettingOrderBy,
    NotificationUserSettingSharedListCursorScope,
} from '@modules/notification/constants/notification.list.constant';
import type { NotificationUserSettingDto } from '@modules/notification/dtos/notification.user-setting.dto';
import type { NotificationUserSettingListRequestDto } from '@modules/notification/dtos/request/notification.user-setting-list.request.dto';
import { EnumNotificationUserSettingOrderBy } from '@modules/notification/enums/notification.enum';
import { NotificationService } from '@modules/notification/services/notification.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class NotificationGetListUserSettingUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, NotificationUserSettingListRequestDto],
    IResponsePaginationReturn<NotificationUserSettingDto>
> {
    constructor(
        private readonly notificationService: NotificationService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        query: NotificationUserSettingListRequestDto
    ): Promise<IResponsePaginationReturn<NotificationUserSettingDto>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: NotificationUserSettingSharedListCursorScope,
            orderBy: NotificationUserSettingOrderBy,
            defaultOrderBy: EnumNotificationUserSettingOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        return this.notificationService.getListUserSetting(
            authContext.userId,
            params
        );
    }
}
