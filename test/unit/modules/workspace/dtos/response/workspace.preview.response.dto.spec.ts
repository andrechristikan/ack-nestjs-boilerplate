import { WorkspacePreviewResponseSchema } from '@modules/workspace/dtos/response/workspace.preview.response.dto';

describe('WorkspacePreviewResponseSchema', () => {
    const row = {
        id: 'workspace-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        deletedAt: null,
        name: 'Acme',
        slug: 'acme-team',
        description: 'Our team workspace',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = WorkspacePreviewResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips audit columns naming a user', () => {
        const result = WorkspacePreviewResponseSchema.parse({
            ...row,
            createdBy: 'user-1',
            updatedBy: 'user-1',
            deletedBy: 'user-1',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(WorkspacePreviewResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(WorkspacePreviewResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(WorkspacePreviewResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(WorkspacePreviewResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(WorkspacePreviewResponseSchema.shape.name.meta()).toEqual({
            description: 'Workspace name',
            example: 'Acme',
        });
        expect(WorkspacePreviewResponseSchema.shape.slug.meta()).toEqual({
            description: 'Workspace slug',
            example: 'acme-team',
        });
        expect(WorkspacePreviewResponseSchema.shape.description.meta()).toEqual(
            {
                description: 'Workspace description',
                example: 'Our team workspace',
            }
        );
    });
});
