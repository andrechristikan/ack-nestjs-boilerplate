import { AnalyticAnomalyDeviceProliferationSummaryResponseSchema } from '@modules/analytic/dtos/response/analytic.anomaly-device-proliferation-summary.response.dto';

describe('AnalyticAnomalyDeviceProliferationSummaryResponseSchema', () => {
    const row = {
        count: 4,
        windowStart: new Date('2026-01-01T00:00:00.000Z'),
        windowEnd: new Date('2026-01-02T00:00:00.000Z'),
        computedAt: new Date('2026-01-02T00:00:05.000Z'),
        metadata: { avg: 1.5, stdDev: 0.25, zScoreThreshold: 3 },
    };

    it('parses a row into exactly the declared fields', () => {
        const result =
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result =
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.parse({
                ...row,
                sessions: [{ id: 'session-1' }],
            });

        expect(result).toEqual(row);
    });

    it('rejects a row without metadata', () => {
        const result =
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.safeParse({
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
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.safeParse({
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
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.count.meta()
        ).toEqual({
            description: 'Rows the detector flagged',
            example: expect.any(Number),
        });
        expect(
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.windowStart.meta()
        ).toEqual({
            description:
                'Start of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.windowEnd.meta()
        ).toEqual({
            description:
                'End of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.computedAt.meta()
        ).toEqual({
            description:
                'When a scheduled job last computed the result; null for a result computed on request or not computed yet',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.metadata.meta()
        ).toEqual({
            description: 'Thresholds and statistics the detector applied',
            example: { avg: 2.5, stdDev: 0.5, zScoreThreshold: 3 },
        });
        expect(
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.metadata.shape.avg.meta()
        ).toEqual({
            description: 'Mean of the scored buckets',
            example: expect.any(Number),
        });
        expect(
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.metadata.shape.stdDev.meta()
        ).toEqual({
            description: 'Standard deviation of the scored buckets',
            example: expect.any(Number),
        });
        expect(
            AnalyticAnomalyDeviceProliferationSummaryResponseSchema.shape.metadata.shape.zScoreThreshold.meta()
        ).toEqual({
            description: 'Z-score above which a bucket is flagged',
            example: 3,
        });
    });
});
