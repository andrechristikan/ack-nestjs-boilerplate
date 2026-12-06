import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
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
import type { IProjectMember } from '@modules/project/interfaces/project.interface';
import { ProjectMemberOrderBy } from '@modules/project/constants/project.list.constant';
import { ProjectGetMembersListUseCase } from '@modules/project/use-cases/project.get-members-list.use-case';
import { ProjectUtil } from '@modules/project/utils/project.util';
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
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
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

    const workspace = { ...buildWorkspace(), id: project.workspaceId };
    const callerId = '507f1f77bcf86cd799439033';
    const workspaceContext = buildWorkspaceContext(
        workspace,
        buildWorkspaceMember(callerId, EnumWorkspaceMemberRole.member)
    );
    const projectContext = buildProjectContext(project, null);

    beforeEach(async () => {
        objectStorageService.toAssetResponse.mockImplementation(asset =>
            asset === null
                ? null
                : {
                      key: asset.key,
                      visibility: asset.visibility,
                      contentType: asset.contentType,
                      url: 'https://cdn.example.com/photo.png',
                  }
        );
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                {
                    provide: ObjectStorageService,
                    useValue: objectStorageService,
                },
                ProjectGetMembersListUseCase,
                ProjectUtil,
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
        it('renders a non-null photo while preserving the caller contact policy', async () => {
            const photo = {
                key: 'users/user-2/photo.png',
                visibility: EnumStorageVisibility.public,
                contentType: 'image/png',
                size: 64,
                etag: null,
            };
            const responsePhoto = {
                key: photo.key,
                visibility: photo.visibility,
                contentType: photo.contentType,
                url: 'https://cdn.example.com/photo.png',
            };
            const member = {
                ...projectMemberRow,
                user: { ...projectMemberRow.user, photo },
            };
            projectMemberService.getMembersList.mockResolvedValue({
                type: EnumPaginationType.cursor,
                perPage: 20,
                hasNext: false,
                data: [member],
            });
            objectStorageService.toAssetResponse.mockReturnValue(responsePhoto);
            const result = await useCase.execute(
                workspaceContext,
                projectContext,
                { perPage: 20 }
            );
            expect(result.data[0]?.user.photo).toEqual(responsePhoto);
            expect(result.data[0]?.user.email).toBe('****@e**********');
            expect(objectStorageService.toAssetResponse).toHaveBeenCalledWith(
                photo
            );
        });
        it('parses the cursor query, merges the store patch, and returns the domain page', async () => {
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

            expect(result).toEqual({
                ...page,
                data: [
                    {
                        ...projectMemberRow,
                        user: {
                            ...projectMemberRow.user,
                            email: '****@e**********',
                        },
                    },
                ],
            });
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
            },
            {
                label: 'a project member who is a workspace member',
                workspaceRole: EnumWorkspaceMemberRole.member,
                projectRole: EnumProjectMemberRole.member,
                email: '****@e**********',
            },
            {
                label: 'a project viewer who is a workspace member',
                workspaceRole: EnumWorkspaceMemberRole.member,
                projectRole: EnumProjectMemberRole.viewer,
                email: '****@e**********',
            },
            {
                label: 'a workspace admin with a project viewer row',
                workspaceRole: EnumWorkspaceMemberRole.admin,
                projectRole: EnumProjectMemberRole.viewer,
                email: 'jane@example.com',
            },
            {
                label: 'a workspace owner with no project row',
                workspaceRole: EnumWorkspaceMemberRole.owner,
                projectRole: null,
                email: 'jane@example.com',
            },
        ])(
            'returns the member email for $label as $email',
            async ({ workspaceRole, projectRole, email }) => {
                const page: IResponsePaginationReturn<IProjectMember> = {
                    type: EnumPaginationType.cursor,
                    perPage: 20,
                    hasNext: false,
                    data: [projectMemberRow],
                };
                projectMemberService.getMembersList.mockResolvedValue(page);

                const result = await useCase.execute(
                    buildWorkspaceContext(
                        workspace,
                        buildWorkspaceMember(callerId, workspaceRole)
                    ),
                    buildProjectContext(
                        project,
                        projectRole === null
                            ? null
                            : buildProjectMember(callerId, projectRole)
                    ),
                    { perPage: 20 }
                );

                expect(result).toEqual({
                    ...page,
                    data: [
                        {
                            ...projectMemberRow,
                            user: { ...projectMemberRow.user, email },
                        },
                    ],
                });
            }
        );
    });
});
