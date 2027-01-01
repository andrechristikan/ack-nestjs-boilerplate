import { buildActivityLogCreateManyEffect } from '@test/unit/helpers/test.unit.activity-log-effect.helper';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import type {
    IPaginationQueryCursorParams,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    EnumActivityLogAction,
    EnumStorageDisk,
    EnumUserStatus,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import type {
    Workspace,
    WorkspaceMember,
} from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { WorkspaceMemberService } from '@modules/workspace/services/workspace.member.service';
import { EnumWorkspaceStatusCodeError } from '@modules/workspace/enums/workspace.status-code.enum';
import { WorkspaceLastOwnerException } from '@modules/workspace/exceptions/workspace.last-owner.exception';
import { WorkspaceMemberForbiddenException } from '@modules/workspace/exceptions/workspace.member-forbidden.exception';
import { WorkspaceMemberNotFoundException } from '@modules/workspace/exceptions/workspace.member-not-found.exception';
import { WorkspacePersonalForbiddenException } from '@modules/workspace/exceptions/workspace.personal-forbidden.exception';
import { WorkspaceMemberPeerForbiddenException } from '@modules/workspace/exceptions/workspace.member-peer-forbidden.exception';
import { WorkspaceHeaderMissingException } from '@modules/workspace/exceptions/workspace.header-missing.exception';
import { WorkspaceNotFoundException } from '@modules/workspace/exceptions/workspace.not-found.exception';
import { WorkspaceRoleForbiddenException } from '@modules/workspace/exceptions/workspace.role-forbidden.exception';
import { WorkspaceSelfTransferException } from '@modules/workspace/exceptions/workspace.self-transfer.exception';
import { WorkspaceTransferTargetInactiveException } from '@modules/workspace/exceptions/workspace.transfer-target-inactive.exception';
import type {
    IWorkspaceMember,
    IWorkspaceMemberWithEmail,
} from '@modules/workspace/interfaces/workspace.interface';
import { WorkspaceMemberRepository } from '@modules/workspace/repositories/workspace.member.repository';
import { WorkspaceRepository } from '@modules/workspace/repositories/workspace.repository';
import {
    buildApiKeyContext,
    buildAuthJwtAccessContext,
    buildRequestContext,
    buildUser,
    buildUserContext,
    buildWorkspace,
    buildWorkspaceMember,
} from '@test/unit/helpers/test.unit.request.helper';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

describe('WorkspaceMemberService', () => {
    const workspaceMemberRepository: MockProxy<WorkspaceMemberRepository> =
        mock<WorkspaceMemberRepository>();
    const workspaceRepository: MockProxy<WorkspaceRepository> =
        mock<WorkspaceRepository>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const userContext = buildUserContext(
        buildUser('user-1', 'jane@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    const firstEntry = buildActivityLogCreateManyEffect('first-entry');
    const secondEntry = buildActivityLogCreateManyEffect('second-entry');
    let service: WorkspaceMemberService;

    const baseMember: WorkspaceMember = {
        ...buildWorkspaceMember('user-1'),
        role: EnumWorkspaceMemberRole.member,
    };
    const workspace: Workspace = buildWorkspace();
    const writtenUpdated: WorkspaceMember = {
        ...baseMember,
        id: 'member-2',
        userId: 'written-user-2',
        role: EnumWorkspaceMemberRole.admin,
    };
    const writtenPromoted: WorkspaceMember = {
        ...baseMember,
        id: 'member-2',
        userId: 'written-user-2',
        role: EnumWorkspaceMemberRole.owner,
    };
    const writtenDemoted: WorkspaceMember = {
        ...baseMember,
        id: 'member-1',
        userId: 'written-user-1',
        role: EnumWorkspaceMemberRole.admin,
    };
    const writtenRemoved: IWorkspaceMemberWithEmail = {
        ...baseMember,
        id: 'member-2',
        userId: 'written-user-2',
        user: {
            id: 'written-user-2',
            email: 'written-user-2@example.com',
            username: 'written-user-2',
            name: null,
        },
    };

    beforeEach(async () => {
        activityLogQueue.recordEffect
            .mockReturnValueOnce(firstEntry)
            .mockReturnValueOnce(secondEntry);
        workspaceMemberRepository.updateRoleInTx.mockResolvedValue(
            writtenUpdated
        );
        workspaceMemberRepository.removeMemberInTx.mockResolvedValue(
            writtenRemoved
        );
        workspaceMemberRepository.promoteToOwnerInTx.mockResolvedValue(
            writtenPromoted
        );
        workspaceMemberRepository.demoteOwnerInTx.mockResolvedValue(
            writtenDemoted
        );

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                WorkspaceMemberService,
                {
                    provide: WorkspaceMemberRepository,
                    useValue: workspaceMemberRepository,
                },
                { provide: WorkspaceRepository, useValue: workspaceRepository },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: OutboxService, useValue: outboxService },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                {
                    provide: StorageObjectService,
                    useValue: storageObjectService,
                },
            ],
        }).compile();

        service = module.get(WorkspaceMemberService);
    });

    describe('toMemberView', () => {
        it('replaces the user photo with its asset view and keeps every other field', () => {
            const photo = {
                key: 'users/user-2/photo.png',
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                size: 64,
                etag: null,
            };
            const view = {
                key: photo.key,
                contentType: photo.contentType,
                size: photo.size,
                url: 'https://cdn.example.com/users/user-2/photo.png',
            };
            const member: IWorkspaceMember = {
                ...baseMember,
                user: {
                    id: 'user-2',
                    email: 'jane@example.com',
                    name: 'Jane Doe',
                    username: 'jane',
                    photo,
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                    createdBy: null,
                    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
                    updatedBy: null,
                    deletedAt: null,
                    deletedBy: null,
                },
            };
            storageObjectService.toAssetView.mockReturnValue(view);

            const result = service.toMemberView(member);

            expect(storageObjectService.toAssetView).toHaveBeenCalledWith(
                photo
            );
            expect(result).toEqual({
                ...member,
                user: { ...member.user, photo: view },
            });
            expect(result.user.email).toBe('jane@example.com');
        });
    });

    describe('managesMembers', () => {
        it('returns true for an owner', () => {
            expect(
                service.managesMembers({
                    ...baseMember,
                    role: EnumWorkspaceMemberRole.owner,
                })
            ).toBe(true);
        });

        it('returns true for an admin', () => {
            expect(
                service.managesMembers({
                    ...baseMember,
                    role: EnumWorkspaceMemberRole.admin,
                })
            ).toBe(true);
        });

        it('returns false for a member', () => {
            expect(
                service.managesMembers({
                    ...baseMember,
                    role: EnumWorkspaceMemberRole.member,
                })
            ).toBe(false);
        });
    });

    describe('toCensoredMember', () => {
        it('censors the member user email and preserves the remaining fields', () => {
            const member: IWorkspaceMember = {
                ...baseMember,
                user: {
                    id: 'user-1',
                    email: 'jane@example.com',
                    name: 'Jane Doe',
                    username: 'jane',
                    photo: null,
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                    createdBy: null,
                    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
                    updatedBy: null,
                    deletedAt: null,
                    deletedBy: null,
                },
            };

            expect(service.toCensoredMember(member)).toEqual({
                ...member,
                user: { ...member.user, email: '****@e**********' },
            });
        });
    });

    describe('validateWorkspaceGuard', () => {
        it('throws WorkspaceMemberForbiddenException after one repository call when the workspace holds no member row', async () => {
            workspaceRepository.findActiveByIdWithMember.mockResolvedValue({
                ...workspace,
                members: [],
            });

            await expect(
                service.validateWorkspaceGuard('workspace-1', 'user-1', [])
            ).rejects.toMatchObject({
                constructor: WorkspaceMemberForbiddenException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.memberForbidden,
            });
            expect(
                workspaceRepository.findActiveByIdWithMember
            ).toHaveBeenCalledTimes(1);
            expect(
                workspaceRepository.findActiveByIdWithMember
            ).toHaveBeenCalledWith('workspace-1', 'user-1');
        });

        it('throws WorkspaceHeaderMissingException with no repository call when the id is null', async () => {
            await expect(
                service.validateWorkspaceGuard(null, 'user-1', [])
            ).rejects.toMatchObject({
                constructor: WorkspaceHeaderMissingException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.headerMissing,
            });
            expect(
                workspaceRepository.findActiveByIdWithMember
            ).not.toHaveBeenCalled();
        });

        it('throws WorkspaceNotFoundException when the repository answers null', async () => {
            workspaceRepository.findActiveByIdWithMember.mockResolvedValue(
                null
            );

            await expect(
                service.validateWorkspaceGuard('workspace-1', 'user-1', [])
            ).rejects.toMatchObject({
                constructor: WorkspaceNotFoundException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.notFound,
            });
        });

        it('throws WorkspaceRoleForbiddenException when the member is neither owner nor in the allowed roles', async () => {
            workspaceRepository.findActiveByIdWithMember.mockResolvedValue({
                ...workspace,
                members: [baseMember],
            });

            await expect(
                service.validateWorkspaceGuard('workspace-1', 'user-1', [
                    EnumWorkspaceMemberRole.admin,
                ])
            ).rejects.toMatchObject({
                constructor: WorkspaceRoleForbiddenException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.roleForbidden,
            });
        });

        it('passes an owner whatever the allowed roles', async () => {
            const owner = {
                ...baseMember,
                role: EnumWorkspaceMemberRole.owner,
            };
            workspaceRepository.findActiveByIdWithMember.mockResolvedValue({
                ...workspace,
                members: [owner],
            });

            const result = await service.validateWorkspaceGuard(
                'workspace-1',
                'user-1',
                [EnumWorkspaceMemberRole.admin]
            );

            expect(result.workspaceMember).toBe(owner);
        });

        it('returns the workspace without its members and the member row', async () => {
            workspaceRepository.findActiveByIdWithMember.mockResolvedValue({
                ...workspace,
                members: [baseMember],
            });

            const result = await service.validateWorkspaceGuard(
                'workspace-1',
                'user-1',
                []
            );

            expect(result).toEqual({
                workspaceId: 'workspace-1',
                workspace,
                workspaceMember: baseMember,
            });
        });
    });

    describe('getOneByWorkspaceAndUser', () => {
        it('delegates to the repository', async () => {
            const member = baseMember;
            workspaceMemberRepository.findOneByWorkspaceAndUser.mockResolvedValue(
                member
            );

            const result = await service.getOneByWorkspaceAndUser(
                'workspace-1',
                'user-1'
            );

            expect(result).toBe(member);
            expect(
                workspaceMemberRepository.findOneByWorkspaceAndUser
            ).toHaveBeenCalledWith('workspace-1', 'user-1');
        });
    });

    describe('existsByWorkspaceAndEmail', () => {
        it('returns true when a member holds the address', async () => {
            workspaceMemberRepository.existsByWorkspaceAndEmail.mockResolvedValue(
                true
            );

            const result = await service.existsByWorkspaceAndEmail(
                'workspace-1',
                'jane@example.com'
            );

            expect(result).toBe(true);
            expect(
                workspaceMemberRepository.existsByWorkspaceAndEmail
            ).toHaveBeenCalledWith('workspace-1', 'jane@example.com');
        });

        it('returns false when no member holds the address', async () => {
            workspaceMemberRepository.existsByWorkspaceAndEmail.mockResolvedValue(
                false
            );

            const result = await service.existsByWorkspaceAndEmail(
                'workspace-1',
                'john@example.com'
            );

            expect(result).toBe(false);
            expect(
                workspaceMemberRepository.existsByWorkspaceAndEmail
            ).toHaveBeenCalledWith('workspace-1', 'john@example.com');
        });
    });

    describe('resolveLastWorkspaceId', () => {
        it('answers the personal workspace when the last one is gone', async () => {
            workspaceMemberRepository.findLastOrPersonalByUser.mockResolvedValue(
                ['workspace-personal']
            );

            const result = await service.resolveLastWorkspaceId(
                'user-1',
                'workspace-1'
            );

            expect(result).toBe('workspace-personal');
            expect(
                workspaceMemberRepository.findLastOrPersonalByUser
            ).toHaveBeenCalledWith('user-1', 'workspace-1');
        });

        it('answers the live last workspace when the personal one comes first', async () => {
            workspaceMemberRepository.findLastOrPersonalByUser.mockResolvedValue(
                ['workspace-personal', 'workspace-1']
            );

            const result = await service.resolveLastWorkspaceId(
                'user-1',
                'workspace-1'
            );

            expect(result).toBe('workspace-1');
        });

        it('answers the personal workspace with no last one', async () => {
            workspaceMemberRepository.findLastOrPersonalByUser.mockResolvedValue(
                ['workspace-personal']
            );

            const result = await service.resolveLastWorkspaceId('user-1', null);

            expect(result).toBe('workspace-personal');
            expect(
                workspaceMemberRepository.findLastOrPersonalByUser
            ).toHaveBeenCalledWith('user-1', null);
        });

        it('returns null when neither workspace exists', async () => {
            workspaceMemberRepository.findLastOrPersonalByUser.mockResolvedValue(
                []
            );

            const result = await service.resolveLastWorkspaceId(
                'user-1',
                'workspace-1'
            );

            expect(result).toBeNull();
        });
    });

    describe('createInTx', () => {
        it('delegates to the repository', async () => {
            const tx: MockProxy<IDatabaseTransactionClient> =
                mock<IDatabaseTransactionClient>();
            const member = baseMember;
            workspaceMemberRepository.createInTx.mockResolvedValue(member);

            const result = await service.createInTx(
                tx,
                'workspace-1',
                'user-1',
                EnumWorkspaceMemberRole.member,
                'actor-1'
            );

            expect(result).toBe(member);
            expect(workspaceMemberRepository.createInTx).toHaveBeenCalledWith(
                tx,
                'workspace-1',
                'user-1',
                EnumWorkspaceMemberRole.member,
                'actor-1'
            );
        });
    });
    describe('getTransferTarget', () => {
        const target = { ...baseMember, id: 'member-2', userId: 'user-2' };
        const activeTarget = {
            ...target,
            user: {
                id: 'user-2',
                status: EnumUserStatus.active,
                isVerified: true,
                passwordAttempt: 0,
                deletedAt: null,
            },
        };

        it('throws WorkspaceSelfTransferException when the target is the actor', async () => {
            await expect(
                service.getTransferTarget(authContext, 'workspace-1', 'user-1')
            ).rejects.toMatchObject({
                constructor: WorkspaceSelfTransferException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.selfTransfer,
            });
            expect(
                workspaceMemberRepository.findOneByWorkspaceAndUserWithUser
            ).not.toHaveBeenCalled();
        });

        it('throws WorkspaceMemberNotFoundException when the target is not a member', async () => {
            workspaceMemberRepository.findOneByWorkspaceAndUserWithUser.mockResolvedValue(
                null
            );

            await expect(
                service.getTransferTarget(authContext, 'workspace-1', 'user-2')
            ).rejects.toMatchObject({
                constructor: WorkspaceMemberNotFoundException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.memberNotFound,
            });
        });

        it.each([
            {
                label: 'is not active',
                user: {
                    id: 'user-2',
                    status: EnumUserStatus.inactive,
                    isVerified: true,
                    passwordAttempt: 0,
                    deletedAt: null,
                },
            },
            {
                label: 'is deleted',
                user: {
                    id: 'user-2',
                    status: EnumUserStatus.active,
                    isVerified: true,
                    passwordAttempt: 0,
                    deletedAt: new Date('2026-01-02T00:00:00.000Z'),
                },
            },
        ])(
            'throws WorkspaceTransferTargetInactiveException when the target account $label',
            async ({ user }) => {
                workspaceMemberRepository.findOneByWorkspaceAndUserWithUser.mockResolvedValue(
                    { ...target, user }
                );

                await expect(
                    service.getTransferTarget(
                        authContext,
                        'workspace-1',
                        'user-2'
                    )
                ).rejects.toMatchObject({
                    constructor: WorkspaceTransferTargetInactiveException,
                    module: 'workspace',
                    statusCode:
                        EnumWorkspaceStatusCodeError.transferTargetInactive,
                });
            }
        );

        it('returns the active target member read by workspace and user', async () => {
            workspaceMemberRepository.findOneByWorkspaceAndUserWithUser.mockResolvedValue(
                activeTarget
            );

            await expect(
                service.getTransferTarget(authContext, 'workspace-1', 'user-2')
            ).resolves.toBe(activeTarget);
            expect(
                workspaceMemberRepository.findOneByWorkspaceAndUserWithUser
            ).toHaveBeenCalledWith('workspace-1', 'user-2');
        });
    });

    describe('getTransferByAdmin', () => {
        const activeUser = {
            id: 'user-2',
            status: EnumUserStatus.active,
            isVerified: true,
            passwordAttempt: 0,
            deletedAt: null,
        };
        const owner = {
            ...baseMember,
            id: 'member-1',
            userId: 'user-1',
            role: EnumWorkspaceMemberRole.owner,
            user: activeUser,
        };
        const target = {
            ...baseMember,
            id: 'member-2',
            userId: 'user-2',
            user: activeUser,
        };

        beforeEach(() => {
            workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                { ...workspace, members: [owner, target] }
            );
        });

        it('throws WorkspaceNotFoundException for a missing or deleted workspace', async () => {
            workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                null
            );

            await expect(
                service.getTransferByAdmin('workspace-1', 'user-2')
            ).rejects.toMatchObject({
                constructor: WorkspaceNotFoundException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.notFound,
            });
            expect(
                workspaceRepository.findActiveByIdWithTransferMembers
            ).toHaveBeenCalledWith('workspace-1', 'user-2');
        });

        it.each([EnumUserStatus.active, EnumUserStatus.inactive])(
            'throws WorkspacePersonalForbiddenException for a personal workspace whose owner is %s',
            async status => {
                workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                    {
                        ...workspace,
                        isPersonal: true,
                        members: [
                            { ...owner, user: { ...activeUser, status } },
                            target,
                        ],
                    }
                );

                await expect(
                    service.getTransferByAdmin('workspace-1', 'user-2')
                ).rejects.toMatchObject({
                    constructor: WorkspacePersonalForbiddenException,
                    module: 'workspace',
                    statusCode: EnumWorkspaceStatusCodeError.personalForbidden,
                });
            }
        );

        it('throws WorkspacePersonalForbiddenException before the self-transfer check', async () => {
            workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                { ...workspace, isPersonal: true, members: [owner] }
            );

            await expect(
                service.getTransferByAdmin('workspace-1', 'user-1')
            ).rejects.toMatchObject({
                constructor: WorkspacePersonalForbiddenException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.personalForbidden,
            });
        });

        it('throws WorkspaceSelfTransferException when the target is the current owner', async () => {
            workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                { ...workspace, members: [owner] }
            );

            await expect(
                service.getTransferByAdmin('workspace-1', 'user-1')
            ).rejects.toMatchObject({
                constructor: WorkspaceSelfTransferException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.selfTransfer,
            });
        });

        it('throws WorkspaceMemberNotFoundException when the workspace has no owner row', async () => {
            workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                { ...workspace, members: [target] }
            );

            await expect(
                service.getTransferByAdmin('workspace-1', 'user-2')
            ).rejects.toMatchObject({
                constructor: WorkspaceMemberNotFoundException,
                statusCode: EnumWorkspaceStatusCodeError.memberNotFound,
            });
        });

        it('throws WorkspaceMemberNotFoundException when the target is not a member', async () => {
            workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                { ...workspace, members: [owner] }
            );

            await expect(
                service.getTransferByAdmin('workspace-1', 'user-2')
            ).rejects.toMatchObject({
                constructor: WorkspaceMemberNotFoundException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.memberNotFound,
            });
        });

        it.each([
            {
                label: 'is not active',
                user: {
                    id: 'user-2',
                    status: EnumUserStatus.blocked,
                    isVerified: true,
                    passwordAttempt: 0,
                    deletedAt: null,
                },
            },
            {
                label: 'is deleted',
                user: {
                    id: 'user-2',
                    status: EnumUserStatus.active,
                    isVerified: true,
                    passwordAttempt: 0,
                    deletedAt: new Date('2026-01-02T00:00:00.000Z'),
                },
            },
        ])(
            'throws WorkspaceTransferTargetInactiveException when the target account $label',
            async ({ user }) => {
                workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                    { ...workspace, members: [owner, { ...target, user }] }
                );

                await expect(
                    service.getTransferByAdmin('workspace-1', 'user-2')
                ).rejects.toMatchObject({
                    constructor: WorkspaceTransferTargetInactiveException,
                    module: 'workspace',
                    statusCode:
                        EnumWorkspaceStatusCodeError.transferTargetInactive,
                });
            }
        );

        it('returns the transfer of a personal workspace whose owner is blocked', async () => {
            const blockedOwner = {
                ...owner,
                user: { ...activeUser, status: EnumUserStatus.blocked },
            };
            workspaceRepository.findActiveByIdWithTransferMembers.mockResolvedValue(
                {
                    ...workspace,
                    isPersonal: true,
                    members: [blockedOwner, target],
                }
            );

            await expect(
                service.getTransferByAdmin('workspace-1', 'user-2')
            ).resolves.toEqual({
                ownerMember: blockedOwner,
                targetMember: target,
                isPersonal: true,
            });
        });

        it('returns the owner member and the target member after one repository read', async () => {
            await expect(
                service.getTransferByAdmin('workspace-1', 'user-2')
            ).resolves.toEqual({
                ownerMember: owner,
                targetMember: target,
                isPersonal: false,
            });
            expect(
                workspaceRepository.findActiveByIdWithTransferMembers
            ).toHaveBeenCalledTimes(1);
        });
    });

    describe('transferOwnershipInTx', () => {
        const tx: MockProxy<IDatabaseTransactionClient> =
            mock<IDatabaseTransactionClient>();
        const actor = { ...baseMember, id: 'member-1', userId: 'user-1' };
        const target = { ...baseMember, id: 'member-2', userId: 'user-2' };
        const actorContext = buildAuthJwtAccessContext('actor-1');

        it('promotes the target and demotes the actor on the tx given, in that order', async () => {
            await service.transferOwnershipInTx(
                tx,
                requestContext,
                apiKeyContext,
                actorContext,
                'workspace-1',
                actor,
                target
            );

            expect(
                workspaceMemberRepository.promoteToOwnerInTx
            ).toHaveBeenCalledWith(tx, 'workspace-1', 'member-1', 'member-2');
            expect(
                workspaceMemberRepository.demoteOwnerInTx
            ).toHaveBeenCalledWith(tx, 'workspace-1', 'member-1');
            expect(
                workspaceMemberRepository.promoteToOwnerInTx
            ).toHaveBeenCalledBefore(workspaceMemberRepository.demoteOwnerInTx);
        });

        it('adds the owner entry and the new owner entry after the swap on the same tx', async () => {
            await service.transferOwnershipInTx(
                tx,
                requestContext,
                apiKeyContext,
                actorContext,
                'workspace-1',
                actor,
                target
            );

            expect(activityLogQueue.recordEffect).toHaveBeenNthCalledWith(
                1,
                requestContext,
                apiKeyContext,
                actorContext,
                {
                    action: EnumActivityLogAction.workspaceOwnershipTransferred,
                    userId: 'actor-1',
                    createdBy: 'actor-1',
                    workspaceId: 'workspace-1',
                    metadata: { targetUserId: 'written-user-2' },
                }
            );
            expect(activityLogQueue.recordEffect).toHaveBeenNthCalledWith(
                2,
                requestContext,
                apiKeyContext,
                actorContext,
                {
                    action: EnumActivityLogAction.workspaceOwnershipTransferredByOwner,
                    userId: 'written-user-2',
                    createdBy: 'actor-1',
                    workspaceId: 'workspace-1',
                    metadata: { actorUserId: 'actor-1' },
                }
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                firstEntry,
                secondEntry,
            ]);
            expect(
                workspaceMemberRepository.demoteOwnerInTx
            ).toHaveBeenCalledBefore(activityLogQueue.recordEffect);
        });

        it('lets WorkspaceMemberPeerForbiddenException of the promote reach the caller untouched and demotes nothing', async () => {
            const forbidden = new WorkspaceMemberPeerForbiddenException();
            workspaceMemberRepository.promoteToOwnerInTx.mockRejectedValue(
                forbidden
            );

            await expect(
                service.transferOwnershipInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    actorContext,
                    'workspace-1',
                    actor,
                    target
                )
            ).rejects.toBe(forbidden);
            expect(
                workspaceMemberRepository.demoteOwnerInTx
            ).not.toHaveBeenCalled();
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });

        it('lets WorkspaceMemberPeerForbiddenException of the demote reach the caller untouched and adds no entry', async () => {
            const forbidden = new WorkspaceMemberPeerForbiddenException();
            workspaceMemberRepository.demoteOwnerInTx.mockRejectedValue(
                forbidden
            );

            await expect(
                service.transferOwnershipInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    actorContext,
                    'workspace-1',
                    actor,
                    target
                )
            ).rejects.toBe(forbidden);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });

    describe('transferOwnershipByAdminInTx', () => {
        const tx: MockProxy<IDatabaseTransactionClient> =
            mock<IDatabaseTransactionClient>();
        const adminContext = buildAuthJwtAccessContext('admin-1');
        const owner = {
            ...baseMember,
            id: 'member-1',
            userId: 'user-1',
            role: EnumWorkspaceMemberRole.owner,
        };
        const target = { ...baseMember, id: 'member-2', userId: 'user-2' };
        const transfer = {
            ownerMember: owner,
            targetMember: target,
            isPersonal: false,
        };
        const personalTransfer = { ...transfer, isPersonal: true };
        const thirdEntry = buildActivityLogCreateManyEffect('third-entry');

        beforeEach(() => {
            activityLogQueue.recordEffect.mockReset();
            activityLogQueue.recordEffect
                .mockReturnValueOnce(firstEntry)
                .mockReturnValueOnce(secondEntry)
                .mockReturnValueOnce(thirdEntry);
        });

        it('swaps the owner on the tx given and adds the admin, previous owner, and new owner entries after the swap', async () => {
            await service.transferOwnershipByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                adminContext,
                'workspace-1',
                transfer
            );

            expect(
                workspaceMemberRepository.promoteToOwnerInTx
            ).toHaveBeenCalledWith(tx, 'workspace-1', 'member-1', 'member-2');
            expect(
                workspaceMemberRepository.demoteOwnerInTx
            ).toHaveBeenCalledWith(tx, 'workspace-1', 'member-1');
            expect(activityLogQueue.recordEffect).toHaveBeenNthCalledWith(
                1,
                requestContext,
                apiKeyContext,
                adminContext,
                {
                    action: EnumActivityLogAction.adminWorkspaceOwnershipTransferred,
                    userId: 'admin-1',
                    createdBy: 'admin-1',
                    workspaceId: 'workspace-1',
                    metadata: {
                        workspaceId: 'workspace-1',
                        previousOwnerUserId: 'written-user-1',
                        targetUserId: 'written-user-2',
                    },
                }
            );
            expect(activityLogQueue.recordEffect).toHaveBeenNthCalledWith(
                2,
                requestContext,
                apiKeyContext,
                adminContext,
                {
                    action: EnumActivityLogAction.workspaceOwnershipRemovedByAdmin,
                    userId: 'written-user-1',
                    createdBy: 'admin-1',
                    workspaceId: 'workspace-1',
                    metadata: {
                        actorUserId: 'admin-1',
                        targetUserId: 'written-user-2',
                    },
                }
            );
            expect(activityLogQueue.recordEffect).toHaveBeenNthCalledWith(
                3,
                requestContext,
                apiKeyContext,
                adminContext,
                {
                    action: EnumActivityLogAction.workspaceOwnershipTransferredByAdmin,
                    userId: 'written-user-2',
                    createdBy: 'admin-1',
                    workspaceId: 'workspace-1',
                    metadata: { actorUserId: 'admin-1' },
                }
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                firstEntry,
                secondEntry,
                thirdEntry,
            ]);
            expect(
                workspaceMemberRepository.demoteOwnerInTx
            ).toHaveBeenCalledBefore(activityLogQueue.recordEffect);
        });

        it('releases the personal mark on the tx given after the swap and before the entries', async () => {
            await service.transferOwnershipByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                adminContext,
                'workspace-1',
                personalTransfer
            );

            expect(
                workspaceRepository.releasePersonalInTx
            ).toHaveBeenCalledWith(tx, 'workspace-1');
            expect(
                workspaceMemberRepository.demoteOwnerInTx
            ).toHaveBeenCalledBefore(workspaceRepository.releasePersonalInTx);
            expect(
                workspaceRepository.releasePersonalInTx
            ).toHaveBeenCalledBefore(outboxService.addManyInTx);
        });

        it('leaves the mark of an ordinary workspace untouched', async () => {
            await service.transferOwnershipByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                adminContext,
                'workspace-1',
                transfer
            );

            expect(
                workspaceRepository.releasePersonalInTx
            ).not.toHaveBeenCalled();
        });

        it('adds no entry when the release fails', async () => {
            const failure = new Error('release failed');
            workspaceRepository.releasePersonalInTx.mockRejectedValue(failure);

            await expect(
                service.transferOwnershipByAdminInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    adminContext,
                    'workspace-1',
                    personalTransfer
                )
            ).rejects.toBe(failure);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });

        it('lets WorkspaceMemberPeerForbiddenException of the promote reach the caller untouched', async () => {
            const forbidden = new WorkspaceMemberPeerForbiddenException();
            workspaceMemberRepository.promoteToOwnerInTx.mockRejectedValue(
                forbidden
            );

            await expect(
                service.transferOwnershipByAdminInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    adminContext,
                    'workspace-1',
                    transfer
                )
            ).rejects.toBe(forbidden);
            expect(
                workspaceMemberRepository.demoteOwnerInTx
            ).not.toHaveBeenCalled();
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });

        it('lets WorkspaceMemberPeerForbiddenException of the demote reach the caller untouched', async () => {
            const forbidden = new WorkspaceMemberPeerForbiddenException();
            workspaceMemberRepository.demoteOwnerInTx.mockRejectedValue(
                forbidden
            );

            await expect(
                service.transferOwnershipByAdminInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    adminContext,
                    'workspace-1',
                    transfer
                )
            ).rejects.toBe(forbidden);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });

    describe('removeByUserInTx', () => {
        it('removes every membership of the user on the given transaction', async () => {
            const tx: MockProxy<IDatabaseTransactionClient> =
                mock<IDatabaseTransactionClient>();
            workspaceMemberRepository.removeByUserInTx.mockResolvedValue(3);

            await expect(service.removeByUserInTx(tx, 'user-1')).resolves.toBe(
                3
            );

            expect(
                workspaceMemberRepository.removeByUserInTx
            ).toHaveBeenCalledWith(tx, 'user-1');
        });
    });

    describe('assertLeavable', () => {
        const owner: WorkspaceMember = {
            ...baseMember,
            role: EnumWorkspaceMemberRole.owner,
        };
        const personal: Workspace = { ...workspace, isPersonal: true };

        it('throws WorkspaceLastOwnerException for the owner of a workspace that is not personal', () => {
            try {
                service.assertLeavable(workspace, owner);
                expect.unreachable();
            } catch (error: unknown) {
                expect(error).toMatchObject({
                    constructor: WorkspaceLastOwnerException,
                    module: 'workspace',
                    statusCode: EnumWorkspaceStatusCodeError.lastOwner,
                });
            }
        });

        it('throws WorkspacePersonalForbiddenException for the owner of a personal workspace', () => {
            try {
                service.assertLeavable(personal, owner);
                expect.unreachable();
            } catch (error: unknown) {
                expect(error).toMatchObject({
                    constructor: WorkspacePersonalForbiddenException,
                    module: 'workspace',
                    statusCode: EnumWorkspaceStatusCodeError.personalForbidden,
                });
            }
        });

        it('returns for a non-owner of a workspace that is not personal', () => {
            expect(
                service.assertLeavable(workspace, baseMember)
            ).toBeUndefined();
        });

        it('returns for a non-owner of a personal workspace', () => {
            expect(
                service.assertLeavable(personal, baseMember)
            ).toBeUndefined();
        });
    });

    describe('leaveWorkspaceInTx', () => {
        const tx: MockProxy<IDatabaseTransactionClient> =
            mock<IDatabaseTransactionClient>();

        it('removes the member on the given transaction guarded by its role and returns the deleted row', async () => {
            const left = await service.leaveWorkspaceInTx(tx, baseMember);

            expect(left).toBe(writtenRemoved);
            expect(
                workspaceMemberRepository.removeMemberInTx
            ).toHaveBeenCalledWith(
                tx,
                'member-1',
                EnumWorkspaceMemberRole.member
            );
        });

        it('lets WorkspaceMemberNotFoundException of the guarded removal reach the caller untouched', async () => {
            const notFound = new WorkspaceMemberNotFoundException();
            workspaceMemberRepository.removeMemberInTx.mockRejectedValue(
                notFound
            );

            await expect(
                service.leaveWorkspaceInTx(tx, baseMember)
            ).rejects.toBe(notFound);
        });
    });

    describe('getMembersList', () => {
        it('delegates to the repository cursor listing', async () => {
            const pagination: IPaginationQueryCursorParams = {
                fingerprint: 'aaaaaaaaaaaaaaaa',
                limit: 20,
                orderBy: [],
            };
            const page: IResponsePaginationReturn<IWorkspaceMember> = {
                type: EnumPaginationType.cursor,
                perPage: 20,
                hasNext: false,
                data: [],
            };
            workspaceMemberRepository.findWithPaginationCursor.mockResolvedValue(
                page
            );

            const result = await service.getMembersList(
                'workspace-1',
                pagination,
                { role: { in: [EnumWorkspaceMemberRole.admin] } }
            );

            expect(result).toBe(page);
            expect(
                workspaceMemberRepository.findWithPaginationCursor
            ).toHaveBeenCalledWith('workspace-1', pagination, {
                role: { in: [EnumWorkspaceMemberRole.admin] },
            });
        });

        it('passes a null role filter when none is given', async () => {
            const pagination: IPaginationQueryCursorParams = {
                fingerprint: 'aaaaaaaaaaaaaaaa',
                limit: 20,
                orderBy: [],
            };
            const page: IResponsePaginationReturn<IWorkspaceMember> = {
                type: EnumPaginationType.cursor,
                perPage: 20,
                hasNext: false,
                data: [],
            };
            workspaceMemberRepository.findWithPaginationCursor.mockResolvedValue(
                page
            );

            const result = await service.getMembersList(
                'workspace-1',
                pagination
            );

            expect(result).toBe(page);
            expect(
                workspaceMemberRepository.findWithPaginationCursor
            ).toHaveBeenCalledWith('workspace-1', pagination, null);
        });
    });

    describe('getPeerTarget', () => {
        const actor = {
            ...baseMember,
            id: 'member-1',
            userId: 'row-user',
            role: EnumWorkspaceMemberRole.admin,
        };
        const target = {
            ...baseMember,
            id: 'member-2',
            userId: 'user-2',
            role: EnumWorkspaceMemberRole.member,
            user: {
                id: 'user-2',
                email: 'user-2@example.com',
                username: 'user-2',
                name: null,
            },
        };

        it('throws WorkspaceMemberNotFoundException when the target member does not exist', async () => {
            workspaceMemberRepository.findByIdAndWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.getPeerTarget(
                    authContext,
                    'workspace-1',
                    actor,
                    'member-2'
                )
            ).rejects.toMatchObject({
                constructor: WorkspaceMemberNotFoundException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.memberNotFound,
            });
        });

        it('throws WorkspaceMemberPeerForbiddenException when the actor targets itself', async () => {
            workspaceMemberRepository.findByIdAndWorkspace.mockResolvedValue({
                ...target,
                userId: 'user-1',
            });

            await expect(
                service.getPeerTarget(
                    authContext,
                    'workspace-1',
                    actor,
                    'member-2'
                )
            ).rejects.toMatchObject({
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.memberPeerForbidden,
                constructor: WorkspaceMemberPeerForbiddenException,
            });
        });

        it('throws WorkspaceMemberPeerForbiddenException when an admin acts on an admin', async () => {
            workspaceMemberRepository.findByIdAndWorkspace.mockResolvedValue({
                ...target,
                role: EnumWorkspaceMemberRole.admin,
            });

            await expect(
                service.getPeerTarget(
                    authContext,
                    'workspace-1',
                    actor,
                    'member-2'
                )
            ).rejects.toMatchObject({
                constructor: WorkspaceMemberPeerForbiddenException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.memberPeerForbidden,
            });
        });

        it('returns the target row with its email read by id and workspace', async () => {
            workspaceMemberRepository.findByIdAndWorkspace.mockResolvedValue(
                target
            );

            await expect(
                service.getPeerTarget(
                    authContext,
                    'workspace-1',
                    actor,
                    'member-2'
                )
            ).resolves.toBe(target);
            expect(
                workspaceMemberRepository.findByIdAndWorkspace
            ).toHaveBeenCalledWith('member-2', 'workspace-1');
        });
    });

    describe('updateMemberRoleInTx', () => {
        const tx: MockProxy<IDatabaseTransactionClient> =
            mock<IDatabaseTransactionClient>();
        const actorContext = buildAuthJwtAccessContext('actor-1');
        const target = {
            ...baseMember,
            id: 'member-2',
            userId: 'user-2',
            role: EnumWorkspaceMemberRole.member,
        };

        it('updates the role guarded by the role read and adds both entries after the write on one tx', async () => {
            await service.updateMemberRoleInTx(
                tx,
                requestContext,
                apiKeyContext,
                actorContext,
                'workspace-1',
                target,
                EnumWorkspaceMemberRole.admin
            );

            expect(
                workspaceMemberRepository.updateRoleInTx
            ).toHaveBeenCalledWith(
                tx,
                'member-2',
                EnumWorkspaceMemberRole.member,
                EnumWorkspaceMemberRole.admin
            );
            expect(activityLogQueue.recordEffect).toHaveBeenNthCalledWith(
                1,
                requestContext,
                apiKeyContext,
                actorContext,
                {
                    action: EnumActivityLogAction.workspaceMemberRoleUpdated,
                    userId: 'actor-1',
                    createdBy: 'actor-1',
                    workspaceId: 'workspace-1',
                    metadata: { targetUserId: 'written-user-2' },
                }
            );
            expect(activityLogQueue.recordEffect).toHaveBeenNthCalledWith(
                2,
                requestContext,
                apiKeyContext,
                actorContext,
                {
                    action: EnumActivityLogAction.workspaceMemberRoleUpdatedByAdmin,
                    userId: 'written-user-2',
                    createdBy: 'actor-1',
                    workspaceId: 'workspace-1',
                    metadata: { actorUserId: 'actor-1' },
                }
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                firstEntry,
                secondEntry,
            ]);
            expect(
                workspaceMemberRepository.updateRoleInTx
            ).toHaveBeenCalledBefore(activityLogQueue.recordEffect);
        });

        it('lets WorkspaceMemberPeerForbiddenException of the guarded update reach the caller untouched and adds no entry', async () => {
            const forbidden = new WorkspaceMemberPeerForbiddenException();
            workspaceMemberRepository.updateRoleInTx.mockRejectedValue(
                forbidden
            );

            await expect(
                service.updateMemberRoleInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    actorContext,
                    'workspace-1',
                    target,
                    EnumWorkspaceMemberRole.admin
                )
            ).rejects.toBe(forbidden);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });

    describe('removeMemberInTx', () => {
        const tx: MockProxy<IDatabaseTransactionClient> =
            mock<IDatabaseTransactionClient>();
        const target = {
            ...baseMember,
            id: 'member-2',
            userId: 'user-2',
            role: EnumWorkspaceMemberRole.member,
            user: {
                id: 'user-2',
                email: 'user-2@example.com',
                username: 'user-2',
                name: null,
            },
        };

        it('removes the member row given on the tx guarded by its role, returns the deleted row, and reads nothing', async () => {
            const removed = await service.removeMemberInTx(tx, target);

            expect(removed).toBe(writtenRemoved);
            expect(
                workspaceMemberRepository.removeMemberInTx
            ).toHaveBeenCalledWith(
                tx,
                'member-2',
                EnumWorkspaceMemberRole.member
            );
            expect(
                workspaceMemberRepository.findByIdAndWorkspace
            ).not.toHaveBeenCalled();
        });

        it('lets WorkspaceMemberNotFoundException of the guarded removal reach the caller untouched', async () => {
            const notFound = new WorkspaceMemberNotFoundException();
            workspaceMemberRepository.removeMemberInTx.mockRejectedValue(
                notFound
            );

            await expect(service.removeMemberInTx(tx, target)).rejects.toBe(
                notFound
            );
        });
    });

    describe('getMembersListByAdmin', () => {
        const pagination: IPaginationQueryOffsetParams = {
            limit: 20,
            skip: 0,
            orderBy: [],
        };

        it('throws WorkspaceNotFoundException when the workspace does not exist', async () => {
            workspaceRepository.findByIdByAdmin.mockResolvedValue(null);
            workspaceMemberRepository.findWithPaginationOffset.mockResolvedValue(
                {
                    type: EnumPaginationType.offset,
                    count: 0,
                    perPage: 20,
                    page: 1,
                    totalPage: 0,
                    hasNext: false,
                    hasPrevious: false,
                    data: [],
                }
            );

            await expect(
                service.getMembersListByAdmin('workspace-1', pagination)
            ).rejects.toMatchObject({
                constructor: WorkspaceNotFoundException,
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.notFound,
            });
        });

        it('returns the paginated members when the workspace exists', async () => {
            workspaceRepository.findByIdByAdmin.mockResolvedValue(workspace);
            const page: IResponsePaginationReturn<IWorkspaceMember> = {
                type: EnumPaginationType.offset,
                count: 1,
                perPage: 20,
                page: 1,
                totalPage: 1,
                hasNext: false,
                hasPrevious: false,
                data: [],
            };
            workspaceMemberRepository.findWithPaginationOffset.mockResolvedValue(
                page
            );

            const result = await service.getMembersListByAdmin(
                'workspace-1',
                pagination
            );

            expect(result).toBe(page);
            expect(
                workspaceMemberRepository.findWithPaginationOffset
            ).toHaveBeenCalledWith('workspace-1', pagination, null);
        });
    });

    describe('isPeerActionAllowed', () => {
        it('returns false when the target is an owner', () => {
            expect(
                service['isPeerActionAllowed'](
                    EnumWorkspaceMemberRole.owner,
                    EnumWorkspaceMemberRole.owner
                )
            ).toBe(false);
        });

        it('returns false when an admin acts on an admin', () => {
            expect(
                service['isPeerActionAllowed'](
                    EnumWorkspaceMemberRole.admin,
                    EnumWorkspaceMemberRole.admin
                )
            ).toBe(false);
        });

        it('returns true when an admin acts on a member', () => {
            expect(
                service['isPeerActionAllowed'](
                    EnumWorkspaceMemberRole.admin,
                    EnumWorkspaceMemberRole.member
                )
            ).toBe(true);
        });

        it('returns true when an owner acts on an admin', () => {
            expect(
                service['isPeerActionAllowed'](
                    EnumWorkspaceMemberRole.owner,
                    EnumWorkspaceMemberRole.admin
                )
            ).toBe(true);
        });
    });

    describe('hasRole', () => {
        it('returns true for an owner whatever the allowed roles', () => {
            expect(
                service['hasRole'](
                    { ...baseMember, role: EnumWorkspaceMemberRole.owner },
                    []
                )
            ).toBe(true);
        });

        it('returns true when the member role is allowed', () => {
            expect(
                service['hasRole'](
                    { ...baseMember, role: EnumWorkspaceMemberRole.admin },
                    [EnumWorkspaceMemberRole.admin]
                )
            ).toBe(true);
        });

        it('returns false when the member role is not allowed', () => {
            expect(
                service['hasRole'](baseMember, [EnumWorkspaceMemberRole.admin])
            ).toBe(false);
        });
    });
});
