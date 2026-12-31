import { ProjectResponseSchema } from '@modules/project/dtos/response/project.response.dto';

describe('ProjectResponseSchema', () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    const updatedAt = new Date('2026-01-03T03:04:05.000Z');

    const row = {
        id: '019b0000-0000-7000-8000-000000000011',
        createdAt,
        createdBy: '019b0000-0000-7000-8000-000000000012',
        updatedAt,
        updatedBy: '019b0000-0000-7000-8000-000000000012',
        deletedAt: null,
        deletedBy: null,
        workspaceId: '019b0000-0000-7000-8000-000000000013',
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
});
