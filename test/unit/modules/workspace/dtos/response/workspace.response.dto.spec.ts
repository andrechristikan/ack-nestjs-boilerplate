import { WorkspaceResponseSchema } from '@modules/workspace/dtos/response/workspace.response.dto';

describe('WorkspaceResponseSchema', () => {
    const row = {
        id: 'workspace-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        deletedAt: null,
        deletedBy: null,
        name: 'Acme',
        slug: 'acme-team',
        description: 'Our team workspace',
        isPublic: false,
        isPersonal: false,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = WorkspaceResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('allows a null description', () => {
        const result = WorkspaceResponseSchema.parse({
            ...row,
            description: null,
        });

        expect(result.description).toBeNull();
    });

    it('strips an undeclared key', () => {
        const result = WorkspaceResponseSchema.parse({
            ...row,
            secret: 'hidden',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(WorkspaceResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(WorkspaceResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(WorkspaceResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(WorkspaceResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(WorkspaceResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(WorkspaceResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(WorkspaceResponseSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
        expect(WorkspaceResponseSchema.shape.name.meta()).toEqual({
            description: 'Workspace name',
            example: 'Acme',
        });
        expect(WorkspaceResponseSchema.shape.slug.meta()).toEqual({
            description: 'Workspace slug',
            example: 'acme-team',
        });
        expect(WorkspaceResponseSchema.shape.description.meta()).toEqual({
            description: 'Workspace description',
            example: 'Our team workspace',
        });
        expect(WorkspaceResponseSchema.shape.isPublic.meta()).toEqual({
            description:
                'Whether the workspace is publicly discoverable for join requests',
            example: false,
        });
        expect(WorkspaceResponseSchema.shape.isPersonal.meta()).toEqual({
            description:
                'Whether the workspace is the personal workspace of its owner',
            example: false,
        });
    });
});
