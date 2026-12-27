import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    ProjectMemberOrderBy,
    ProjectMemberUserListCursorScope,
} from '@modules/project/constants/project.list.constant';
import type { ProjectMemberListRequestDto } from '@modules/project/dtos/request/project.member-list.request.dto';
import type {
    IProjectContext,
    IProjectMemberView,
} from '@modules/project/interfaces/project.interface';
import { ProjectMemberService } from '@modules/project/services/project.member.service';
import type { IWorkspaceContext } from '@modules/workspace/interfaces/workspace.interface';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { EnumProjectMemberOrderBy } from '@modules/project/enums/project.enum';
import { ProjectUtil } from '@modules/project/utils/project.util';

@Injectable()
export class ProjectGetMembersListUseCase implements IAppUseCase<
    [IWorkspaceContext, IProjectContext, ProjectMemberListRequestDto],
    IResponsePaginationReturn<IProjectMemberView>
> {
    constructor(
        private readonly projectMemberService: ProjectMemberService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService,
        private readonly projectUtil: ProjectUtil
    ) {}

    async execute(
        workspaceContext: IWorkspaceContext,
        projectContext: IProjectContext,
        query: ProjectMemberListRequestDto
    ): Promise<IResponsePaginationReturn<IProjectMemberView>> {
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
            if (managesMembers) {
                return this.projectMemberService.toMemberView(member);
            }

            const censored = this.projectUtil.toCensoredMember(member);
            return this.projectMemberService.toMemberView(censored);
        });
        return { data: members, ...others };
    }
}
