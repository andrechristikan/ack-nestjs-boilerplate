import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import {
    EnumTermPolicyType,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import type { IUserCreateWithWorkspaceInput } from '@modules/user/interfaces/user.interface';
import { WorkspaceUtil } from '@modules/workspace/utils/workspace.util';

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
        workspace: {
            workspaceId: 'workspace-1',
            slugCandidates: ['slug-a', 'slug-b'],
            name: 'User One',
        },
        invite: null,
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        createdBy: 'user-1',
    };

    const invitedInput: IUserCreateWithWorkspaceInput = {
        ...personalInput,
        userId: 'user-2',
        workspace: {
            workspaceId: 'workspace-2',
            slugCandidates: ['slug-c', 'slug-d'],
            name: 'User Two',
        },
        invite: {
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
            providers: [WorkspaceUtil],
        }).compile();

        util = module.get(WorkspaceUtil);
    });

    describe('buildOwnedUsers', () => {
        it('maps every input, an invited one included, into its personal row at the given slug attempt', () => {
            const result = util.buildOwnedUsers(
                [personalInput, invitedInput],
                1
            );

            expect(result).toEqual([
                {
                    userId: 'user-1',
                    workspaceId: 'workspace-1',
                    name: 'User One',
                    slug: 'slug-b',
                },
                {
                    userId: 'user-2',
                    workspaceId: 'workspace-2',
                    name: 'User Two',
                    slug: 'slug-d',
                },
            ]);
        });
    });

    describe('countSlugAttempts', () => {
        it('returns the smallest candidate count across the inputs', () => {
            const shorter: IUserCreateWithWorkspaceInput = {
                ...invitedInput,
                workspace: {
                    workspaceId: 'workspace-3',
                    slugCandidates: ['slug-x'],
                    name: 'User Three',
                },
            };

            expect(util.countSlugAttempts([personalInput, shorter])).toBe(1);
            expect(util.countSlugAttempts([invitedInput])).toBe(2);
        });
    });
});
