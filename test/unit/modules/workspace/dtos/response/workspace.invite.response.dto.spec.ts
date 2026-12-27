import {
    EnumProjectMemberRole,
    EnumWorkspaceInviteStatus,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import { WorkspaceInviteResponseSchema } from '@modules/workspace/dtos/response/workspace.invite.response.dto';

describe('WorkspaceInviteResponseSchema', () => {
    const row = {
        id: 'invite-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        workspaceId: 'workspace-1',
        email: 'invitee@example.com',
        workspaceRole: EnumWorkspaceMemberRole.member,
        projectId: 'project-1',
        projectRole: EnumProjectMemberRole.member,
        reference: 'WIN-abc123',
        expiredAt: new Date('2026-02-01T00:00:00.000Z'),
        status: EnumWorkspaceInviteStatus.pending,
        invitedByUserId: 'user-1',
        acceptedAt: null,
        acceptedByUserId: null,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = WorkspaceInviteResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('allows null projectId, projectRole, acceptedAt, and acceptedByUserId', () => {
        const result = WorkspaceInviteResponseSchema.parse({
            ...row,
            projectId: null,
            projectRole: null,
        });

        expect(result.projectId).toBeNull();
        expect(result.projectRole).toBeNull();
    });

    it('strips deletedAt, deletedBy, and an undeclared key such as the hashed token', () => {
        const result = WorkspaceInviteResponseSchema.parse({
            ...row,
            deletedAt: new Date('2026-03-01T00:00:00.000Z'),
            deletedBy: 'user-2',
            tokenHash: 'hashed-token',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(WorkspaceInviteResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(WorkspaceInviteResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(WorkspaceInviteResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(WorkspaceInviteResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(WorkspaceInviteResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(WorkspaceInviteResponseSchema.shape.workspaceId.meta()).toEqual({
            description: 'Identifier of the workspace the invite belongs to',
            example: expect.any(String),
        });
        expect(WorkspaceInviteResponseSchema.shape.email.meta()).toEqual({
            description: 'Email address the invite is sent to',
            example: expect.any(String),
        });
        expect(
            WorkspaceInviteResponseSchema.shape.workspaceRole.meta()
        ).toEqual({
            description: 'Workspace role granted when the invite is accepted',
            example: 'member',
        });
        expect(WorkspaceInviteResponseSchema.shape.projectId.meta()).toEqual({
            description:
                'Identifier of the project the invite also grants, if any',
            example: expect.any(String),
        });
        expect(WorkspaceInviteResponseSchema.shape.projectRole.meta()).toEqual({
            description:
                'Project role granted when the invite is accepted, if any',
            example: 'member',
        });
        expect(WorkspaceInviteResponseSchema.shape.reference.meta()).toEqual({
            description: 'Human-readable reference of the invite',
            example: 'WIN-abc123',
        });
        expect(WorkspaceInviteResponseSchema.shape.expiredAt.meta()).toEqual({
            description: 'When the invite expires',
            example: expect.any(Date),
        });
        expect(WorkspaceInviteResponseSchema.shape.status.meta()).toEqual({
            description: 'Current status of the invite',
            example: 'pending',
        });
        expect(
            WorkspaceInviteResponseSchema.shape.invitedByUserId.meta()
        ).toEqual({
            description: 'Identifier of the user who sent the invite',
            example: expect.any(String),
        });
        expect(WorkspaceInviteResponseSchema.shape.acceptedAt.meta()).toEqual({
            description: 'When the invite was accepted',
            example: expect.any(Date),
        });
        expect(
            WorkspaceInviteResponseSchema.shape.acceptedByUserId.meta()
        ).toEqual({
            description: 'Identifier of the user who accepted the invite',
            example: expect.any(String),
        });
    });
});
