import { ConfigService } from '@nestjs/config';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumProjectMemberRole } from '@generated/prisma-client/client';
import type {
    Project,
    ProjectMember,
    WorkspaceMember,
} from '@generated/prisma-client/client';
import type { ProjectMemberUpdateRoleRequestDto } from '@modules/project/dtos/request/project.member-update-role.request.dto';
import { ProjectMemberNotFoundException } from '@modules/project/exceptions/project.member-not-found.exception';
import { ProjectMemberPeerForbiddenException } from '@modules/project/exceptions/project.member-peer-forbidden.exception';
import { ProjectMemberService } from '@modules/project/services/project.member.service';
import type { IProjectMemberActor } from '@modules/project/interfaces/project.interface';
import { ProjectUtil } from '@modules/project/utils/project.util';
import { ProjectUpdateMemberRoleUseCase } from '@modules/project/use-cases/project.update-member-role.use-case';
import {
    buildApiKeyContext,
    buildAuthJwtAccessContext,
    buildProjectContext,
    buildRequestContext,
    buildUser,
    buildUserContext,
    buildWorkspace,
    buildWorkspaceContext,
    buildWorkspaceMember,
} from '@test/unit/helpers/test.unit.request.helper';

describe('ProjectUpdateMemberRoleUseCase', () => {
    const projectMemberService: MockProxy<ProjectMemberService> =
        mock<ProjectMemberService>();

    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const tx = {} as IDatabaseTransactionClient;

    let useCase: ProjectUpdateMemberRoleUseCase;

    const actorMember: WorkspaceMember = buildWorkspaceMember(
        '019b0000-0000-7000-8000-000000000033'
    );

    const actor: IProjectMemberActor = {
        hasWorkspaceBypass: true,
    };

    const project: Project = {
        id: '019b0000-0000-7000-8000-000000000011',
        workspaceId: '019b0000-0000-7000-8000-000000000012',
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

    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const userContext = buildUserContext(
        buildUser('019b0000-0000-7000-8000-000000000033', 'jane@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    const workspaceContext = buildWorkspaceContext(
        { ...buildWorkspace(), id: project.workspaceId },
        actorMember
    );
    const projectContext = buildProjectContext(project, null);

    beforeEach(async () => {
        databaseService.withTransaction.mockImplementation(fn => fn(tx));

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProjectUpdateMemberRoleUseCase,
                {
                    provide: ProjectMemberService,
                    useValue: projectMemberService,
                },
                ProjectUtil,
                { provide: DatabaseService, useValue: databaseService },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
            ],
        }).compile();

        useCase = module.get(ProjectUpdateMemberRoleUseCase);
    });

    describe('execute', () => {
        const targetMemberId = '019b0000-0000-7000-8000-000000000021';
        const body: ProjectMemberUpdateRoleRequestDto = {
            role: EnumProjectMemberRole.admin,
        };
        const targetMember: ProjectMember = {
            id: targetMemberId,
            projectId: project.id,
            userId: '019b0000-0000-7000-8000-000000000022',
            role: EnumProjectMemberRole.member,
            joinedAt: new Date('2026-01-01T00:00:00.000Z'),
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            createdBy: null,
            updatedAt: new Date('2026-01-01T00:00:00.000Z'),
            updatedBy: null,
        };

        const args = [
            requestContext,
            apiKeyContext,
            authContext,
            workspaceContext,
            projectContext,
            targetMemberId,
            body,
        ] as const;

        it('reads the role-updatable member, then updates the role in one transaction on one tx', async () => {
            projectMemberService.getRoleUpdatableMember.mockResolvedValue(
                targetMember
            );

            const result = await useCase.execute(...args);

            expect(result).toEqual({});
            expect(
                projectMemberService.getRoleUpdatableMember
            ).toHaveBeenCalledWith(project, actor, targetMemberId, body.role);
            expect(databaseService.withTransaction).toHaveBeenCalledTimes(1);
            expect(
                projectMemberService.updateMemberRoleInTx
            ).toHaveBeenCalledWith(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                project,
                targetMember,
                body.role
            );
        });

        it('rethrows the check exception and opens no transaction', async () => {
            const failure = new ProjectMemberNotFoundException();
            projectMemberService.getRoleUpdatableMember.mockRejectedValue(
                failure
            );

            await expect(useCase.execute(...args)).rejects.toBe(failure);
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('passes a rejected typed exception through untouched', async () => {
            const failure = new ProjectMemberPeerForbiddenException();
            projectMemberService.getRoleUpdatableMember.mockResolvedValue(
                targetMember
            );
            projectMemberService.updateMemberRoleInTx.mockRejectedValue(
                failure
            );

            await expect(useCase.execute(...args)).rejects.toBe(failure);
        });
    });
});
