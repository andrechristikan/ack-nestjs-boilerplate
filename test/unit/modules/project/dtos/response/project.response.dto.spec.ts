import { ProjectResponseSchema } from '@modules/project/dtos/response/project.response.dto';

describe('ProjectResponseSchema', () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    const updatedAt = new Date('2026-01-03T03:04:05.000Z');

    const row = {
        id: '507f1f77bcf86cd799439011',
        createdAt,
        createdBy: '507f1f77bcf86cd799439012',
        updatedAt,
        updatedBy: '507f1f77bcf86cd799439012',
        deletedAt: null,
        deletedBy: null,
        workspaceId: '507f1f77bcf86cd799439013',
        name: 'Website Revamp',
        slug: 'website-revamp',
        description: 'Marketing site redesign',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = ProjectResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null description', () => {
        const result = ProjectResponseSchema.parse({
            ...row,
            description: null,
        });

        expect(result).toEqual({ ...row, description: null });
    });

    it('strips an undeclared key', () => {
        const result = ProjectResponseSchema.parse({
            ...row,
            internalNote: 'hidden',
        });

        expect(result).toEqual(row);
    });

    it('rejects a createdAt that is not a Date', () => {
        const result = ProjectResponseSchema.safeParse({
            ...row,
            createdAt: createdAt.toISOString(),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['createdAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects a missing description', () => {
        const { description: _description, ...rest } = row;

        const result = ProjectResponseSchema.safeParse(rest);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['description'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(ProjectResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(ProjectResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(ProjectResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(ProjectResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(ProjectResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(ProjectResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(ProjectResponseSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
        expect(ProjectResponseSchema.shape.workspaceId.meta()).toEqual({
            description: 'Identifier of the workspace the project belongs to',
            example: expect.any(String),
        });
        expect(ProjectResponseSchema.shape.name.meta()).toEqual({
            description: 'Project name',
            example: 'Website Revamp',
        });
        expect(ProjectResponseSchema.shape.slug.meta()).toEqual({
            description: 'Project slug',
            example: 'website-revamp',
        });
        expect(ProjectResponseSchema.shape.description.meta()).toEqual({
            description: 'Project description',
            example: 'Marketing site redesign',
        });
    });
});
