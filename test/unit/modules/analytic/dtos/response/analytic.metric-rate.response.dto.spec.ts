import { AnalyticMetricRateResponseSchema } from '@modules/analytic/dtos/response/analytic.metric-rate.response.dto';

describe('AnalyticMetricRateResponseSchema', () => {
    const row = { count: 4, total: 10, rate: 0.4 };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticMetricRateResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticMetricRateResponseSchema.parse({
            ...row,
            email: 'user@example.com',
        });

        expect(result).toEqual(row);
    });

    it('describes the rate on a 0-100 scale', () => {
        expect(
            AnalyticMetricRateResponseSchema.shape.rate.meta()?.description
        ).toContain('0-100');
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticMetricRateResponseSchema.shape.count.meta()).toEqual({
            description: 'Number of rows matching the metric window',
            example: expect.any(Number),
        });
        expect(AnalyticMetricRateResponseSchema.shape.total.meta()).toEqual({
            description: 'Number of rows the count is measured against',
            example: expect.any(Number),
        });
        expect(AnalyticMetricRateResponseSchema.shape.rate.meta()).toEqual({
            description:
                'Count divided by total, as a percentage between 0-100',
            example: expect.any(Number),
        });
    });
});
