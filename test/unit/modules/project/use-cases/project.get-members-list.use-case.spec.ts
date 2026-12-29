import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import {
    EnumPaginationOrderDirectionType,
    EnumPaginationType,
} from '@common/pagination/enums/pagination.enum';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    EnumProjectMemberRole,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import type { Project } from '@generated/prisma-client/client';
import type { IPaginationQueryCursorParams } from '@common/pagination/interfaces/pagination.interface';
import type { ProjectMemberListRequestDto } from '@modules/project/dtos/request/project.member-list.request.dto';
import { ProjectMemberService } from '@modules/project/services/project.member.service';
import type {
    IProjectMember,
    IProjectMemberView,
} from '@modules/project/interfaces/project.interface';
import { ProjectMemberOrderBy } from '@modules/project/constants/project.list.constant';
import { ProjectGetMembersListUseCase } from '@modules/project/use-cases/project.get-members-list.use-case';
import {
    buildProjectContext,
    buildProjectMember,
    buildWorkspace,
    buildWorkspaceContext,
    buildWorkspaceMember,
} from '@test/unit/helpers/test.unit.request.helper';
import { EnumProjectMemberOrderBy } from '@modules/project/enums/project.enum';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

describe('ProjectGetMembersListUseCase', () => {
    const projectMemberService: MockProxy<ProjectMemberService> =
        mock<ProjectMemberService>();

    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();

    const pagination: IPaginationQueryCursorParams = {
        fingerprint: '511e62f8636f8271',
        orderBy: [{ createdAt: EnumPaginationOrderDirectionType.desc }],
        limit: 20,
    };

    let useCase: ProjectGetMembersListUseCase;

    const project: Project = {
        id: '507f1f77bcf86cd799439011',
        workspaceId: '507f1f77bcf86cd799439012',
        name: 'Website Revamp',
        slug: 'p-abc123',
        description: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
    };

    const projectMemberRow: IProjectMember = {
        id: '507f1f77bcf86cd799439021',
        projectId: project.id,
        userId: '507f1f77bcf86cd799439022',
        role: EnumProjectMemberRole.member,
        joinedAt: new Date('2026-01-01T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        user: {
            id: '507f1f77bcf86cd799439022',
            email: 'jane@example.com',
            name: 'Jane Smith',
            username: 'meadowlark',
            photo: null,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            createdBy: null,
            updatedAt: new Date('2026-01-01T00:00:00.000Z'),
            updatedBy: null,
            deletedAt: null,
            deletedBy: null,
        },
    };

    const memberView: IProjectMemberView = {
        ...projectMemberRow,
        user: { ...projectMemberRow.user, photo: null },
    };

    const workspace = { ...buildWorkspace(), id: project.workspaceId };
    const callerId = '507f1f77bcf86cd799439033';
    const workspaceContext = buildWorkspaceContext(
        workspace,
        buildWorkspaceMember(callerId, EnumWorkspaceMemberRole.member)
    );
    const projectContext = buildProjectContext(project, null);

    beforeEach(async () => {
        projectMemberService.toMemberView.mockReturnValue(memberView);
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProjectGetMembersListUseCase,
                {
                    provide: ProjectMemberService,
                    useValue: projectMemberService,
                },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: RequestStoreService, useValue: requestStoreService },
            ],
        }).compile();

        useCase = module.get(ProjectGetMembersListUseCase);
    });

    describe('execute', () => {
        it('parses the cursor query, merges the store patch, and returns the view page', async () => {
            const query: ProjectMemberListRequestDto = { perPage: 20 };
            const page: IResponsePaginationReturn<IProjectMember> = {
                type: EnumPaginationType.cursor,
                perPage: 20,
                hasNext: false,
                data: [projectMemberRow],
            };
            projectMemberService.getMembersList.mockResolvedValue(page);

            const result = await useCase.execute(
                workspaceContext,
                projectContext,
                query
            );

            expect(result).toEqual({ ...page, data: [memberView] });
            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                {
                    perPage: 20,
                    orderBy: EnumProjectMemberOrderBy.latest,
                    availableSearch: [],
                    availableOrderBy: Object.keys(ProjectMemberOrderBy),
                }
            );
            expect(projectMemberService.getMembersList).toHaveBeenCalledWith(
                project,
                pagination
            );
        });

        it.each([
            {
                label: 'a project admin who is a workspace member',
                workspaceRole: EnumWorkspaceMemberRole.member,
                projectRole: EnumProjectMemberRole.admin,
                email: 'jane@example.com',
                managesMembers: true,
            },
            {
                label: 'a project member who is a workspace member',
                workspaceRole: EnumWorkspaceMemberRole.member,
                projectRole: EnumProjectMemberRole.member,
                email: '****@e**********',
                managesMembers: false,
            },
            {
                label: 'a project viewer who is a workspace member',
                workspaceRole: EnumWorkspaceMemberRole.member,
                projectRole: EnumProjectMemberRole.viewer,
                email: '****@e**********',
                managesMembers: false,
            },
            {
                label: 'a workspace admin with a project viewer row',
                workspaceRole: EnumWorkspaceMemberRole.admin,
                projectRole: EnumProjectMemberRole.viewer,
                email: 'jane@example.com',
                managesMembers: true,
            },
            {
                label: 'a workspace owner with no project row',
                workspaceRole: EnumWorkspaceMemberRole.owner,
                projectRole: null,
                email: 'jane@example.com',
                managesMembers: true,
            },
        ])(
            'returns the member email for $label as $email',
            async ({ workspaceRole, projectRole, email, managesMembers }) => {
                const exposed: IProjectMember = {
                    ...projectMemberRow,
                    user: { ...projectMemberRow.user, email },
                };
                const page: IResponsePaginationReturn<IProjectMember> = {
                    type: EnumPaginationType.cursor,
                    perPage: 20,
                    hasNext: false,
                    data: [projectMemberRow],
                };
                projectMemberService.getMembersList.mockResolvedValue(page);
                projectMemberService.managesMembers.mockReturnValue(
                    managesMembers
                );
                projectMemberService.toCensoredMember.mockImplementation(
                    member => ({ ...member, user: { ...member.user, email } })
                );
                const callerWorkspaceMember = buildWorkspaceMember(
                    callerId,
                    workspaceRole
                );
                const callerProjectMember =
                    projectRole === null
                        ? null
                        : buildProjectMember(callerId, projectRole);

                const result = await useCase.execute(
                    buildWorkspaceContext(workspace, callerWorkspaceMember),
                    buildProjectContext(project, callerProjectMember),
                    { perPage: 20 }
                );

                expect(
                    projectMemberService.managesMembers
                ).toHaveBeenCalledExactlyOnceWith(
                    callerWorkspaceMember,
                    callerProjectMember
                );
                expect(
                    projectMemberService.toCensoredMember
                ).toHaveBeenCalledTimes(managesMembers ? 0 : 1);
                expect(
                    projectMemberService.toMemberView
                ).toHaveBeenCalledExactlyOnceWith(exposed);
                expect(result).toEqual({ ...page, data: [memberView] });
            }
        );
    });
});
