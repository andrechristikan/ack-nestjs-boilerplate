import {
    EnumProjectMemberRole,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import { WorkspaceInviteCreateRequestSchema } from '@modules/workspace/dtos/request/workspace.invite-create.request.dto';
import { EnumWorkspaceInviteExpiry } from '@modules/workspace/enums/workspace.enum';

describe('WorkspaceInviteCreateRequestSchema', () => {
    const payload = {
        email: 'invitee@example.com',
        workspaceRole: EnumWorkspaceMemberRole.member,
        projectId: '507f1f77bcf86cd799439011',
        projectRole: EnumProjectMemberRole.member,
        expiryDuration: EnumWorkspaceInviteExpiry.sevenDays,
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = WorkspaceInviteCreateRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('trims and lowercases the email', () => {
        const result = WorkspaceInviteCreateRequestSchema.parse({
            email: '  Invitee@Example.com  ',
            workspaceRole: EnumWorkspaceMemberRole.member,
        });

        expect(result.email).toBe('invitee@example.com');
    });

    it('parses with only the required fields', () => {
        const result = WorkspaceInviteCreateRequestSchema.parse({
            email: 'invitee@example.com',
            workspaceRole: EnumWorkspaceMemberRole.admin,
        });

        expect(result).toEqual({
            email: 'invitee@example.com',
            workspaceRole: EnumWorkspaceMemberRole.admin,
        });
    });

    it('rejects an invalid email with its message path', () => {
        const result = WorkspaceInviteCreateRequestSchema.safeParse({
            ...payload,
            email: 'not-an-email',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                code: 'custom',
                path: ['email'],
                message: 'request.error.email.invalid',
            }),
        ]);
    });

    it('accepts an email of 100 characters', () => {
        const email = `${'a'.repeat(64)}@${'b'.repeat(31)}.com`;

        const result = WorkspaceInviteCreateRequestSchema.safeParse({
            ...payload,
            email,
        });

        expect(email).toHaveLength(100);
        expect(result.success).toBe(true);
    });

    it('rejects an email of 101 characters with a too_big issue', () => {
        const email = `${'a'.repeat(64)}@${'b'.repeat(32)}.com`;

        const result = WorkspaceInviteCreateRequestSchema.safeParse({
            ...payload,
            email,
        });

        expect(email).toHaveLength(101);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ code: 'too_big', path: ['email'] }),
        ]);
    });

    it('rejects a workspaceRole of owner', () => {
        const result = WorkspaceInviteCreateRequestSchema.safeParse({
            ...payload,
            workspaceRole: 'owner',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['workspaceRole'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a projectId that is not a MongoID', () => {
        const result = WorkspaceInviteCreateRequestSchema.safeParse({
            ...payload,
            projectId: 'not-an-id',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['projectId'], code: 'too_small' }),
            expect.objectContaining({
                path: ['projectId'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = WorkspaceInviteCreateRequestSchema.safeParse({
            ...payload,
            extra: true,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            WorkspaceInviteCreateRequestSchema.shape.email.in.meta()
        ).toEqual({
            description: 'Email of the person being invited',
            example: expect.any(String),
        });
        expect(
            WorkspaceInviteCreateRequestSchema.shape.workspaceRole.meta()
        ).toEqual({
            description:
                'Workspace role granted once the invite is accepted; owner can never be invited',
            example: 'member',
        });
        expect(
            WorkspaceInviteCreateRequestSchema.shape.projectId.meta()
        ).toEqual({
            description:
                'Project to also join; must belong to the current workspace. Requires projectRole',
            example: expect.any(String),
        });
        expect(
            WorkspaceInviteCreateRequestSchema.shape.projectRole.meta()
        ).toEqual({
            description:
                'Project role granted on accept; required when projectId is set, otherwise omitted',
            example: 'member',
        });
        expect(
            WorkspaceInviteCreateRequestSchema.shape.expiryDuration.meta()
        ).toEqual({
            description:
                'Invite expiry duration in days; omitted falls back to the configured default (currently 7 days)',
            example: 7,
        });
    });
});
