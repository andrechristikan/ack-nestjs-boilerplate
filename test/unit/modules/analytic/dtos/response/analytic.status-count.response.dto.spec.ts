import { AnalyticStatusCountResponseSchema } from '@modules/analytic/dtos/response/analytic.status-count.response.dto';

describe('AnalyticStatusCountResponseSchema', () => {
    const row = { statuses: [{ status: 'pending', count: 2 }] };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticStatusCountResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticStatusCountResponseSchema.parse({
            ...row,
            userId: 'user-1',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticStatusCountResponseSchema.shape.statuses.meta()).toEqual(
            { description: 'One counted row per status of a fixed status enum' }
        );
        expect(
            AnalyticStatusCountResponseSchema.shape.statuses.element.shape.status.meta()
        ).toEqual({ description: 'Status the row counts', example: 'pending' });
        expect(
            AnalyticStatusCountResponseSchema.shape.statuses.element.shape.count.meta()
        ).toEqual({
            description: 'Number of rows holding the status',
            example: expect.any(Number),
        });
    });
});
