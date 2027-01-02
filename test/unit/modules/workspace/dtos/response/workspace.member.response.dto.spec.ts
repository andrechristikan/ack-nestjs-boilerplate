import { EnumWorkspaceMemberRole } from '@generated/prisma-client/client';
import { WorkspaceMemberResponseSchema } from '@modules/workspace/dtos/response/workspace.member.response.dto';

describe('WorkspaceMemberResponseSchema', () => {
    const user = {
        id: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        email: 'jane@example.com',
        name: 'Jane Doe',
        username: 'jane',
        photo: {
            key: 'photos/jane.jpg',
            contentType: 'image/jpeg',
            size: 1024,
            url: 'https://cdn.example.com/photos/jane.jpg',
        },
    };

    const row = {
        id: 'member-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        workspaceId: 'workspace-1',
        userId: 'user-1',
        user,
        role: EnumWorkspaceMemberRole.member,
        joinedAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    it('parses a row into exactly the declared fields', () => {
        const result = WorkspaceMemberResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('allows a null photo on the embedded user', () => {
        const result = WorkspaceMemberResponseSchema.parse({
            ...row,
            user: { ...user, photo: null },
        });

        expect(result.user.photo).toBeNull();
    });

    it('strips deletedAt, deletedBy, and an undeclared key', () => {
        const result = WorkspaceMemberResponseSchema.parse({
            ...row,
            deletedAt: new Date('2026-03-01T00:00:00.000Z'),
            deletedBy: 'user-2',
            extra: true,
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(WorkspaceMemberResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(WorkspaceMemberResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(WorkspaceMemberResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(WorkspaceMemberResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(WorkspaceMemberResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(WorkspaceMemberResponseSchema.shape.workspaceId.meta()).toEqual({
            description: 'Identifier of the workspace the member belongs to',
            example: expect.any(String),
        });
        expect(WorkspaceMemberResponseSchema.shape.userId.meta()).toEqual({
            description: 'Identifier of the member user',
            example: expect.any(String),
        });
        expect(WorkspaceMemberResponseSchema.shape.user.meta()).toEqual({
            description: 'Embedded user of this workspace member',
            example: {
                id: expect.any(String),
                email: expect.any(String),
                createdAt: expect.any(Date),
                createdBy: expect.any(String),
                updatedAt: expect.any(Date),
                updatedBy: expect.any(String),
                deletedAt: expect.any(Date),
                deletedBy: expect.any(String),
                name: expect.any(String),
                username: expect.any(String),
                photo: {
                    key: expect.any(String),
                    contentType: 'image/jpeg',
                    size: 48213,
                    url: expect.any(String),
                },
            },
        });
        expect(WorkspaceMemberResponseSchema.shape.role.meta()).toEqual({
            description: 'Workspace role of the member',
            example: 'member',
        });
        expect(WorkspaceMemberResponseSchema.shape.joinedAt.meta()).toEqual({
            description: 'When the user joined the workspace',
            example: expect.any(Date),
        });
    });
});
