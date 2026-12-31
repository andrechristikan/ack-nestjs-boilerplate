import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import type { WorkspaceMember } from '@generated/prisma-client/client';
import {
    EnumProjectMemberRole,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { ProjectUtil } from '@modules/project/utils/project.util';
import type { IProjectMember } from '@modules/project/interfaces/project.interface';
import {
    buildProjectMember,
    buildWorkspaceMember,
} from '@test/unit/helpers/test.unit.request.helper';

describe('ProjectUtil', () => {
    let util: ProjectUtil;

    const member: WorkspaceMember = {
        ...buildWorkspaceMember('019b0000-0000-7000-8000-000000000013'),
        role: EnumWorkspaceMemberRole.member,
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [ProjectUtil, HelperStringService],
        }).compile();

        util = module.get(ProjectUtil);
    });

    describe('hasWorkspaceBypass', () => {
        it('returns true when the workspace member role is owner', () => {
            const result = util.hasWorkspaceBypass({
                ...member,
                role: EnumWorkspaceMemberRole.owner,
            });

            expect(result).toBe(true);
        });

        it('returns true when the workspace member role is admin', () => {
            const result = util.hasWorkspaceBypass({
                ...member,
                role: EnumWorkspaceMemberRole.admin,
            });

            expect(result).toBe(true);
        });

        it('returns false when the workspace member role is member', () => {
            const result = util.hasWorkspaceBypass({
                ...member,
                role: EnumWorkspaceMemberRole.member,
            });

            expect(result).toBe(false);
        });
    });

    describe('mapMemberActor', () => {
        it('maps the workspace member to its workspace bypass', () => {
            const result = util.mapMemberActor({
                ...member,
                role: EnumWorkspaceMemberRole.admin,
            });

            expect(result).toEqual({ hasWorkspaceBypass: true });
        });

        it('maps a plain workspace member to no bypass', () => {
            const result = util.mapMemberActor(member);

            expect(result).toEqual({ hasWorkspaceBypass: false });
        });
    });

    describe('managesMembers', () => {
        it('returns true for a workspace owner with no project row', () => {
            const result = util.managesMembers(
                { ...member, role: EnumWorkspaceMemberRole.owner },
                null
            );

            expect(result).toBe(true);
        });

        it('returns true for a workspace admin with a project viewer row', () => {
            const result = util.managesMembers(
                { ...member, role: EnumWorkspaceMemberRole.admin },
                buildProjectMember(member.userId, EnumProjectMemberRole.viewer)
            );

            expect(result).toBe(true);
        });

        it('returns true for a workspace member with a project admin row', () => {
            const result = util.managesMembers(
                member,
                buildProjectMember(member.userId, EnumProjectMemberRole.admin)
            );

            expect(result).toBe(true);
        });

        it.each([EnumProjectMemberRole.member, EnumProjectMemberRole.viewer])(
            'returns false for a workspace member with a project %s row',
            role => {
                const result = util.managesMembers(
                    member,
                    buildProjectMember(member.userId, role)
                );

                expect(result).toBe(false);
            }
        );
    });

    describe('toCensoredMember', () => {
        it('censors the member user email and preserves the remaining fields', () => {
            const projectMember: IProjectMember = {
                id: 'project-member-1',
                projectId: 'project-1',
                userId: 'user-1',
                role: EnumProjectMemberRole.member,
                joinedAt: new Date('2026-01-01T00:00:00.000Z'),
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
                createdBy: null,
                updatedAt: new Date('2026-01-01T00:00:00.000Z'),
                updatedBy: null,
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

            expect(util.toCensoredMember(projectMember)).toEqual({
                ...projectMember,
                user: { ...projectMember.user, email: '****@e**********' },
            });
        });
    });
});
