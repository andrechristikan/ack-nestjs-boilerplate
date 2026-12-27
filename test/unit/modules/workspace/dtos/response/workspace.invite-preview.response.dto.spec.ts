import { EnumWorkspaceMemberRole } from '@generated/prisma-client/client';
import { WorkspaceInvitePreviewResponseSchema } from '@modules/workspace/dtos/response/workspace.invite-preview.response.dto';

describe('WorkspaceInvitePreviewResponseSchema', () => {
    const row = {
        workspaceName: 'Acme',
        inviterName: 'Jane Doe',
        workspaceRole: EnumWorkspaceMemberRole.member,
        expiredAt: new Date('2026-02-01T00:00:00.000Z'),
    };

    it('parses a row into exactly the declared fields', () => {
        const result = WorkspaceInvitePreviewResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key such as the token or an internal id', () => {
        const result = WorkspaceInvitePreviewResponseSchema.parse({
            ...row,
            id: 'invite-1',
            inviteToken: 'secret-token',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            WorkspaceInvitePreviewResponseSchema.shape.workspaceName.meta()
        ).toEqual({
            description: 'Name of the workspace the invite is for',
            example: 'Acme',
        });
        expect(
            WorkspaceInvitePreviewResponseSchema.shape.inviterName.meta()
        ).toEqual({
            description: 'Display name of the person who sent the invite',
            example: expect.any(String),
        });
        expect(
            WorkspaceInvitePreviewResponseSchema.shape.workspaceRole.meta()
        ).toEqual({
            description: 'Workspace role the invite grants',
            example: 'member',
        });
        expect(
            WorkspaceInvitePreviewResponseSchema.shape.expiredAt.meta()
        ).toEqual({
            description: 'When the invite expires',
            example: expect.any(Date),
        });
    });
});
