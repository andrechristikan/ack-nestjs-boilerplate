import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import type { ActivityLogMetadataResponseDto } from '@modules/activity-log/dtos/response/activity-log.metadata.response.dto';
import type { ActivityLogResponseDto } from '@modules/activity-log/dtos/response/activity-log.response.dto';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { ActivityLogAdminWorkspaceListRequestDto } from '@modules/activity-log/dtos/request/activity-log.admin-workspace-list.request.dto';
import { ActivityLogService } from '@modules/activity-log/services/activity-log.service';
import { Injectable } from '@nestjs/common';
import { ActivityLogOrderBy } from '@modules/activity-log/constants/activity-log.list.constant';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { EnumActivityLogOrderBy } from '@modules/activity-log/enums/activity-log.enum';

@Injectable()
export class ActivityLogGetListOffsetByWorkspaceUseCase implements IAppUseCase<
    [string, ActivityLogAdminWorkspaceListRequestDto],
    IResponsePaginationReturn<ActivityLogResponseDto>
> {
    constructor(
        private readonly activityLogService: ActivityLogService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService,
        private readonly objectStorageService: ObjectStorageService
    ) {}

    async execute(
        workspaceId: string,
        query: ActivityLogAdminWorkspaceListRequestDto
    ): Promise<IResponsePaginationReturn<ActivityLogResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.offset(query, {
            orderBy: ActivityLogOrderBy,
            defaultOrderBy: EnumActivityLogOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const { data, ...others } =
            await this.activityLogService.getListOffsetByWorkspace(
                workspaceId,
                query.userId ?? null,
                params
            );

        const responseData = data.map(entry => {
            const photo = this.objectStorageService.toAssetResponse(
                entry.user.photo
            );
            return {
                ...entry,
                metadata:
                    entry.metadata as ActivityLogMetadataResponseDto | null,
                user: { ...entry.user, photo },
            };
        });

        return { data: responseData, ...others };
    }
}
