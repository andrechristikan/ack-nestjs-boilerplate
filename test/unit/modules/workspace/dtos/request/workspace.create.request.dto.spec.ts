import { WorkspaceCreateRequestSchema } from '@modules/workspace/dtos/request/workspace.create.request.dto';

describe('WorkspaceCreateRequestSchema', () => {
    const payload = {
        name: 'acme',
        description: 'our team workspace',
        isPublic: false,
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = WorkspaceCreateRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses with only the required name', () => {
        const result = WorkspaceCreateRequestSchema.parse({ name: 'acme' });

        expect(result).toEqual({ name: 'acme' });
    });

    it('rejects an empty name', () => {
        const result = WorkspaceCreateRequestSchema.safeParse({
            ...payload,
            name: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['name'], code: 'too_small' }),
        ]);
    });

    it('rejects a name over 150 characters', () => {
        const result = WorkspaceCreateRequestSchema.safeParse({
            ...payload,
            name: 'a'.repeat(151),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['name'], code: 'too_big' }),
        ]);
    });

    it('rejects a description over 500 characters', () => {
        const result = WorkspaceCreateRequestSchema.safeParse({
            ...payload,
            description: 'a'.repeat(501),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['description'], code: 'too_big' }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = WorkspaceCreateRequestSchema.safeParse({
            ...payload,
            extra: true,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('trims and lower-cases name and description and rejects a whitespace-only name', () => {
        expect(
            WorkspaceCreateRequestSchema.parse({
                name: ' Acme Team ',
                description: '  Our TEAM  ',
            })
        ).toEqual({ name: 'acme team', description: 'our team' });
        expect(
            WorkspaceCreateRequestSchema.safeParse({ name: '   ' }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({ path: ['name'], code: 'too_small' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(WorkspaceCreateRequestSchema.shape.name.meta()).toEqual({
            description: 'Workspace name',
            example: 'acme',
        });
        expect(WorkspaceCreateRequestSchema.shape.description.meta()).toEqual({
            description: 'Workspace description',
            example: 'our team workspace',
        });
        expect(WorkspaceCreateRequestSchema.shape.isPublic.meta()).toEqual({
            description:
                'Whether the workspace is publicly discoverable for join requests',
            example: false,
            default: false,
        });
    });
});
