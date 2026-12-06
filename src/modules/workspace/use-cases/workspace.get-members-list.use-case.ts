import type { WorkspaceMemberResponseDto } from '@modules/workspace/dtos/response/workspace.member.response.dto';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationFilterUtil } from '@common/pagination/utils/pagination.filter.util';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { Prisma } from '@generated/prisma-client/client';
import {
    WorkspaceMemberDefaultRole,
    WorkspaceMemberOrderBy,
    WorkspaceMemberUserListCursorScope,
} from '@modules/workspace/constants/workspace.list.constant';
import type { WorkspaceMemberListRequestDto } from '@modules/workspace/dtos/request/workspace.member-list.request.dto';
import type { IWorkspaceContext } from '@modules/workspace/interfaces/workspace.interface';
import { WorkspaceMemberService } from '@modules/workspace/services/workspace.member.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { EnumWorkspaceMemberOrderBy } from '@modules/workspace/enums/workspace.enum';
import { WorkspaceUtil } from '@modules/workspace/utils/workspace.util';

@Injectable()
export class WorkspaceGetMembersListUseCase implements IAppUseCase<
    [IWorkspaceContext, WorkspaceMemberListRequestDto],
    IResponsePaginationReturn<WorkspaceMemberResponseDto>
> {
    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly workspaceMemberService: WorkspaceMemberService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly paginationFilterUtil: PaginationFilterUtil,
        private readonly requestStoreService: RequestStoreService,
        private readonly workspaceUtil: WorkspaceUtil
    ) {}

    async execute(
        workspaceContext: IWorkspaceContext,
        query: WorkspaceMemberListRequestDto
    ): Promise<IResponsePaginationReturn<WorkspaceMemberResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: WorkspaceMemberUserListCursorScope,
            orderBy: WorkspaceMemberOrderBy,
            defaultOrderBy: EnumWorkspaceMemberOrderBy.latest,
        });
        const role = this.paginationFilterUtil.inEnum(
            Prisma.WorkspaceMemberScalarFieldEnum.role,
            query.role,
            WorkspaceMemberDefaultRole
        );
        this.requestStoreService.merge(PaginationStoreKey, {
            ...storePatch,
            filters: {
                ...storePatch.filters,
                ...(role?.storeFilter ?? {}),
            },
        });

        const { data, ...others } =
            await this.workspaceMemberService.getMembersList(
                workspaceContext.workspace.id,
                params,
                role?.where
            );

        const managesMembers = this.workspaceUtil.managesMembers(
            workspaceContext.workspaceMember
        );

        const members = data.map(member => {
            const censored = this.workspaceUtil.toCensoredMember(member);
            const exposed = managesMembers ? member : censored;
            const photo = this.objectStorageService.toAssetResponse(
                exposed.user.photo
            );
            return { ...exposed, user: { ...exposed.user, photo } };
        });
        return { data: members, ...others };
    }
}
