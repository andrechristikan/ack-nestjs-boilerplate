import type { ProjectMemberResponseDto } from '@modules/project/dtos/response/project.member.response.dto';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    ProjectMemberOrderBy,
    ProjectMemberUserListCursorScope,
} from '@modules/project/constants/project.list.constant';
import type { ProjectMemberListRequestDto } from '@modules/project/dtos/request/project.member-list.request.dto';
import type { IProjectContext } from '@modules/project/interfaces/project.interface';
import { ProjectMemberService } from '@modules/project/services/project.member.service';
import type { IWorkspaceContext } from '@modules/workspace/interfaces/workspace.interface';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { EnumProjectMemberOrderBy } from '@modules/project/enums/project.enum';
import { ProjectUtil } from '@modules/project/utils/project.util';

@Injectable()
export class ProjectGetMembersListUseCase implements IAppUseCase<
    [IWorkspaceContext, IProjectContext, ProjectMemberListRequestDto],
    IResponsePaginationReturn<ProjectMemberResponseDto>
> {
    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly projectMemberService: ProjectMemberService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService,
        private readonly projectUtil: ProjectUtil
    ) {}

    async execute(
        workspaceContext: IWorkspaceContext,
        projectContext: IProjectContext,
        query: ProjectMemberListRequestDto
    ): Promise<IResponsePaginationReturn<ProjectMemberResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: ProjectMemberUserListCursorScope,
            orderBy: ProjectMemberOrderBy,
            defaultOrderBy: EnumProjectMemberOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const { data, ...others } =
            await this.projectMemberService.getMembersList(
                projectContext.project,
                params
            );

        const managesMembers = this.projectUtil.managesMembers(
            workspaceContext.workspaceMember,
            projectContext.projectMember
        );

        const members = data.map(member => {
            const censored = this.projectUtil.toCensoredMember(member);
            const exposed = managesMembers ? member : censored;
            const photo = this.objectStorageService.toAssetResponse(
                exposed.user.photo
            );
            return { ...exposed, user: { ...exposed.user, photo } };
        });
        return { data: members, ...others };
    }
}
