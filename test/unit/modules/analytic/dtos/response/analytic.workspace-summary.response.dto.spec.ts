import { AnalyticWorkspaceSummaryResponseSchema } from '@modules/analytic/dtos/response/analytic.workspace-summary.response.dto';

describe('AnalyticWorkspaceSummaryResponseSchema', () => {
    const row = { memberCount: 3, projectCount: 2, activityCount: 9 };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticWorkspaceSummaryResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticWorkspaceSummaryResponseSchema.parse({
            ...row,
            ownerId: 'user-1',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticWorkspaceSummaryResponseSchema.shape.memberCount.meta()
        ).toEqual({
            description: 'Members of the workspace',
            example: expect.any(Number),
        });
        expect(
            AnalyticWorkspaceSummaryResponseSchema.shape.projectCount.meta()
        ).toEqual({
            description: 'Projects of the workspace',
            example: expect.any(Number),
        });
        expect(
            AnalyticWorkspaceSummaryResponseSchema.shape.activityCount.meta()
        ).toEqual({
            description: 'Activity rows recorded for the workspace',
            example: expect.any(Number),
        });
    });
});
