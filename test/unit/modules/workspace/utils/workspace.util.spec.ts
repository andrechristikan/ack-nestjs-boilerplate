import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import {
    EnumTermPolicyType,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import { EnumUserCreateWorkspaceContextType } from '@modules/user/enums/user.enum';
import type { IUserCreateWithWorkspaceInput } from '@modules/user/interfaces/user.interface';
import type { IWorkspaceMember } from '@modules/workspace/interfaces/workspace.interface';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { WorkspaceUtil } from '@modules/workspace/utils/workspace.util';
import { buildWorkspaceMember } from '@test/unit/helpers/test.unit.request.helper';

describe('WorkspaceUtil', () => {
    let util: WorkspaceUtil;

    const personalInput: IUserCreateWithWorkspaceInput = {
        userId: 'user-1',
        email: 'user1@example.com',
        name: 'User One',
        username: 'alice',
        countryId: 'country-1',
        roleId: 'role-1',
        signUpFrom: EnumUserSignUpFrom.website,
        signUpWith: EnumUserSignUpWith.credential,
        isVerified: false,
        verifiedAt: null,
        acceptedTermPolicyTypes: [EnumTermPolicyType.termsOfService],
        password: null,
        passwordHistoryType: null,
        verification: null,
        login: null,
        workspaceContext: {
            type: EnumUserCreateWorkspaceContextType.personal,
            workspaceId: 'workspace-1',
            slugCandidates: ['slug-a', 'slug-b'],
            name: 'User One',
        },
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        createdBy: 'user-1',
    };

    const inviteInput: IUserCreateWithWorkspaceInput = {
        ...personalInput,
        userId: 'user-2',
        workspaceContext: {
            type: EnumUserCreateWorkspaceContextType.invite,
            workspaceId: 'workspace-1',
            workspaceInviteId: 'invite-1',
            invitedByUserId: 'user-1',
            workspaceMemberRole: EnumWorkspaceMemberRole.member,
            projectId: null,
            projectMemberRole: null,
        },
        createdBy: 'user-2',
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [WorkspaceUtil, HelperStringService],
        }).compile();

        util = module.get(WorkspaceUtil);
    });

    describe('buildOwnedUsers', () => {
        it('maps only personal-context inputs into owned users at the given slug attempt', () => {
            const result = util.buildOwnedUsers(
                [personalInput, inviteInput],
                1
            );

            expect(result).toEqual([
                {
                    userId: 'user-1',
                    workspaceId: 'workspace-1',
                    name: 'User One',
                    slug: 'slug-b',
                },
            ]);
        });
    });

    describe('managesMembers', () => {
        it('returns true for an owner', () => {
            expect(
                util.managesMembers(
                    buildWorkspaceMember(
                        'user-1',
                        EnumWorkspaceMemberRole.owner
                    )
                )
            ).toBe(true);
        });

        it('returns true for an admin', () => {
            expect(
                util.managesMembers(
                    buildWorkspaceMember(
                        'user-1',
                        EnumWorkspaceMemberRole.admin
                    )
                )
            ).toBe(true);
        });

        it('returns false for a member', () => {
            expect(
                util.managesMembers(
                    buildWorkspaceMember(
                        'user-1',
                        EnumWorkspaceMemberRole.member
                    )
                )
            ).toBe(false);
        });
    });

    describe('toCensoredMember', () => {
        it('censors the member user email and preserves the remaining fields', () => {
            const member = {
                id: 'member-1',
                workspaceId: 'workspace-1',
                userId: 'user-1',
                role: EnumWorkspaceMemberRole.member,
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
                createdBy: null,
                updatedAt: new Date('2026-01-01T00:00:00.000Z'),
                updatedBy: null,
                joinedAt: new Date('2026-01-01T00:00:00.000Z'),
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
            } satisfies IWorkspaceMember;

            expect(util.toCensoredMember(member)).toEqual({
                ...member,
                user: { ...member.user, email: '****@e**********' },
            });
        });
    });

    describe('countSlugAttempts', () => {
        it('returns the smallest candidate count across personal-context inputs', () => {
            const shorter: IUserCreateWithWorkspaceInput = {
                ...personalInput,
                workspaceContext: {
                    type: EnumUserCreateWorkspaceContextType.personal,
                    workspaceId: 'workspace-3',
                    slugCandidates: ['slug-x'],
                    name: 'User Three',
                },
            };

            expect(util.countSlugAttempts([personalInput, shorter])).toBe(1);
        });

        it('returns a single attempt when no input carries slug candidates', () => {
            expect(util.countSlugAttempts([inviteInput])).toBe(1);
        });
    });
});
