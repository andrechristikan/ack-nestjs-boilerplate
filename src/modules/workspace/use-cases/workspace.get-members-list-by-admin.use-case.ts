import type { WorkspaceMemberResponseDto } from '@modules/workspace/dtos/response/workspace.member.response.dto';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { WorkspaceMemberOrderBy } from '@modules/workspace/constants/workspace.list.constant';
import type { WorkspaceAdminMemberListRequestDto } from '@modules/workspace/dtos/request/workspace.admin-member-list.request.dto';
import { WorkspaceMemberService } from '@modules/workspace/services/workspace.member.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { EnumWorkspaceMemberOrderBy } from '@modules/workspace/enums/workspace.enum';

@Injectable()
export class WorkspaceGetMembersListByAdminUseCase implements IAppUseCase<
    [string, WorkspaceAdminMemberListRequestDto],
    IResponsePaginationReturn<WorkspaceMemberResponseDto>
> {
    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly workspaceMemberService: WorkspaceMemberService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        workspaceId: string,
        query: WorkspaceAdminMemberListRequestDto
    ): Promise<IResponsePaginationReturn<WorkspaceMemberResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.offset(query, {
            orderBy: WorkspaceMemberOrderBy,
            defaultOrderBy: EnumWorkspaceMemberOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const { data, ...others } =
            await this.workspaceMemberService.getMembersListByAdmin(
                workspaceId,
                params
            );

        const members = data.map(member => {
            const photo = this.objectStorageService.toAssetResponse(
                member.user.photo
            );
            return { ...member, user: { ...member.user, photo } };
        });
        return { data: members, ...others };
    }
}
