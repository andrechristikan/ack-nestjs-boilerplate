import { AnalyticAnomalySummaryResponseSchema } from '@modules/analytic/dtos/response/analytic.anomaly-summary.response.dto';

describe('AnalyticAnomalySummaryResponseSchema', () => {
    const windowStart = new Date('2026-01-01T00:00:00.000Z');
    const windowEnd = new Date('2026-01-02T00:00:00.000Z');
    const computedAt = new Date('2026-01-02T00:00:05.000Z');
    const summary = { count: 1, windowStart, windowEnd, computedAt };

    it('parses a summary into exactly the declared fields', () => {
        const result = AnalyticAnomalySummaryResponseSchema.parse(summary);

        expect(result).toEqual(summary);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticAnomalySummaryResponseSchema.parse({
            ...summary,
            metadata: { avg: 1 },
            sessions: [{ id: 'session-1' }],
        });

        expect(result).toEqual(summary);
    });

    it.each(['windowStart', 'windowEnd', 'computedAt'])(
        'rejects a summary without the %s key',
        key => {
            const { [key]: _omitted, ...rest } = summary as Record<
                string,
                unknown
            >;

            const result = AnalyticAnomalySummaryResponseSchema.safeParse(rest);

            expect(result.error?.issues).toEqual([
                expect.objectContaining({ path: [key], code: 'invalid_type' }),
            ]);
        }
    );

    it('parses windowStart, windowEnd, and computedAt as null', () => {
        const result = AnalyticAnomalySummaryResponseSchema.parse({
            count: 0,
            windowStart: null,
            windowEnd: null,
            computedAt: null,
        });

        expect(result).toEqual({
            count: 0,
            windowStart: null,
            windowEnd: null,
            computedAt: null,
        });
    });

    it('rejects the former window string', () => {
        const result = AnalyticAnomalySummaryResponseSchema.safeParse({
            ...summary,
            windowStart: '3600000',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['windowStart'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticAnomalySummaryResponseSchema.shape.count.meta()).toEqual(
            {
                description: 'Rows the detector flagged',
                example: expect.any(Number),
            }
        );
        expect(
            AnalyticAnomalySummaryResponseSchema.shape.windowStart.meta()
        ).toEqual({
            description:
                'Start of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalySummaryResponseSchema.shape.windowEnd.meta()
        ).toEqual({
            description:
                'End of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalySummaryResponseSchema.shape.computedAt.meta()
        ).toEqual({
            description:
                'When a scheduled job last computed the result; null for a result computed on request or not computed yet',
            example: expect.any(Date),
        });
    });
});
