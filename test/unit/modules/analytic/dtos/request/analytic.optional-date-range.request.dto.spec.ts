import { AnalyticOptionalDateRangeRequestSchema } from '@modules/analytic/dtos/request/analytic.optional-date-range.request.dto';

describe('AnalyticOptionalDateRangeRequestSchema', () => {
    const startDate: Date = new Date('2026-01-01T00:00:00.000Z');
    const endDate: Date = new Date('2026-02-01T00:00:00.000Z');
    const payload = { startDate, endDate };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticOptionalDateRangeRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty object when both dates are omitted', () => {
        const result = AnalyticOptionalDateRangeRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('rejects an undeclared key', () => {
        const result = AnalyticOptionalDateRangeRequestSchema.safeParse({
            ...payload,
            windowMs: 3600000,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticOptionalDateRangeRequestSchema.shape.startDate.meta()
        ).toEqual({
            description: 'Optional range start (inclusive)',
            example: '2026-01-01T00:00:00.000Z',
        });
        expect(
            AnalyticOptionalDateRangeRequestSchema.shape.endDate.meta()
        ).toEqual({
            description: 'Optional range end (exclusive)',
            example: '2026-02-01T00:00:00.000Z',
        });
    });
});
