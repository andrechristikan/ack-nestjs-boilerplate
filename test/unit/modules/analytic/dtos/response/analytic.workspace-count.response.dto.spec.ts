import { AnalyticWorkspaceCountResponseSchema } from '@modules/analytic/dtos/response/analytic.workspace-count.response.dto';

describe('AnalyticWorkspaceCountResponseSchema', () => {
    const row = { workspaceId: 'workspace-1', count: 3 };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticWorkspaceCountResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticWorkspaceCountResponseSchema.parse({
            ...row,
            name: 'secret-workspace',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticWorkspaceCountResponseSchema.shape.workspaceId.meta()
        ).toEqual({
            description: 'Identifier of the counted workspace',
            example: expect.any(String),
        });
        expect(AnalyticWorkspaceCountResponseSchema.shape.count.meta()).toEqual(
            {
                description: 'Number of rows belonging to the workspace',
                example: expect.any(Number),
            }
        );
    });
});
