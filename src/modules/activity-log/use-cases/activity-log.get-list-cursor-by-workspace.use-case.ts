import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import type { ActivityLogMetadataResponseDto } from '@modules/activity-log/dtos/response/activity-log.metadata.response.dto';
import type { ActivityLogResponseDto } from '@modules/activity-log/dtos/response/activity-log.response.dto';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { ActivityLogSharedListRequestDto } from '@modules/activity-log/dtos/request/activity-log.shared-list.request.dto';
import { ActivityLogUtil } from '@modules/activity-log/utils/activity-log.util';
import { ActivityLogService } from '@modules/activity-log/services/activity-log.service';
import { Injectable } from '@nestjs/common';
import {
    ActivityLogOrderBy,
    ActivityLogSharedWorkspaceListCursorScope,
} from '@modules/activity-log/constants/activity-log.list.constant';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import type { IWorkspaceContext } from '@modules/workspace/interfaces/workspace.interface';
import { EnumActivityLogOrderBy } from '@modules/activity-log/enums/activity-log.enum';

@Injectable()
export class ActivityLogGetListCursorByWorkspaceUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, IWorkspaceContext, ActivityLogSharedListRequestDto],
    IResponsePaginationReturn<ActivityLogResponseDto>
> {
    constructor(
        private readonly activityLogService: ActivityLogService,
        private readonly activityLogUtil: ActivityLogUtil,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService,
        private readonly objectStorageService: ObjectStorageService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        workspaceContext: IWorkspaceContext,
        query: ActivityLogSharedListRequestDto
    ): Promise<IResponsePaginationReturn<ActivityLogResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: ActivityLogSharedWorkspaceListCursorScope,
            orderBy: ActivityLogOrderBy,
            defaultOrderBy: EnumActivityLogOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const { data, ...others } =
            await this.activityLogService.getListCursorByWorkspace(
                workspaceContext.workspace.id,
                authContext.userId,
                params
            );

        const maskedData = this.activityLogUtil.toMaskedList(
            data,
            authContext.userId
        );

        const responseData = maskedData.map(entry => {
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
