import { AnalyticAnomalyImpossibleTravelSummaryResponseSchema } from '@modules/analytic/dtos/response/analytic.anomaly-impossible-travel-summary.response.dto';

describe('AnalyticAnomalyImpossibleTravelSummaryResponseSchema', () => {
    const row = {
        count: 4,
        windowStart: new Date('2026-01-01T00:00:00.000Z'),
        windowEnd: new Date('2026-01-02T00:00:00.000Z'),
        computedAt: new Date('2026-01-02T00:00:05.000Z'),
        metadata: { minDistanceKm: 500, maxDeltaInMs: 3600000 },
    };

    it('parses a row into exactly the declared fields', () => {
        const result =
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result =
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.parse({
                ...row,
                sessions: [{ id: 'session-1' }],
            });

        expect(result).toEqual(row);
    });

    it('rejects a row without metadata', () => {
        const result =
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.safeParse({
                count: row.count,
                windowStart: row.windowStart,
                windowEnd: row.windowEnd,
                computedAt: row.computedAt,
            });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['metadata'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects a summary without the window and computedAt keys', () => {
        const result =
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.safeParse({
                count: row.count,
                metadata: row.metadata,
            });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['windowStart'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['windowEnd'],
                code: 'invalid_type',
            }),
            expect.objectContaining({
                path: ['computedAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.shape.count.meta()
        ).toEqual({
            description: 'Rows the detector flagged',
            example: expect.any(Number),
        });
        expect(
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.shape.windowStart.meta()
        ).toEqual({
            description:
                'Start of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.shape.windowEnd.meta()
        ).toEqual({
            description:
                'End of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.shape.computedAt.meta()
        ).toEqual({
            description:
                'When a scheduled job last computed the result; null for a result computed on request or not computed yet',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.shape.metadata.meta()
        ).toEqual({
            description: 'Thresholds the detector applied',
            example: { minDistanceKm: 500, maxDeltaInMs: 3600000 },
        });
        expect(
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.shape.metadata.shape.minDistanceKm.meta()
        ).toEqual({
            description: 'Distance in kilometers two sessions must differ by',
            example: 500,
        });
        expect(
            AnalyticAnomalyImpossibleTravelSummaryResponseSchema.shape.metadata.shape.maxDeltaInMs.meta()
        ).toEqual({
            description: 'Milliseconds allowed between the two sessions',
            example: 3600000,
        });
    });
});
