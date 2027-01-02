import { AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema } from '@modules/analytic/dtos/response/analytic.anomaly-failed-login-spike-summary.response.dto';

describe('AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema', () => {
    const row = {
        count: 4,
        windowStart: new Date('2026-01-01T00:00:00.000Z'),
        windowEnd: new Date('2026-01-02T00:00:00.000Z'),
        computedAt: new Date('2026-01-02T00:00:05.000Z'),
        metadata: { nearLockoutMinAttempt: 4 },
    };

    it('parses a row into exactly the declared fields', () => {
        const result =
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result =
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.parse({
                ...row,
                sessions: [{ id: 'session-1' }],
            });

        expect(result).toEqual(row);
    });

    it('strips a bucketCount key from metadata', () => {
        const result =
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.parse({
                ...row,
                metadata: { ...row.metadata, bucketCount: 2 },
            });

        expect(result).toEqual(row);
    });

    it('rejects a row without metadata', () => {
        const result =
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.safeParse({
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
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.safeParse({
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
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.shape.count.meta()
        ).toEqual({
            description: 'Rows the detector flagged',
            example: expect.any(Number),
        });
        expect(
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.shape.windowStart.meta()
        ).toEqual({
            description:
                'Start of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.shape.windowEnd.meta()
        ).toEqual({
            description:
                'End of the window the detector scanned; null when it has none',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.shape.computedAt.meta()
        ).toEqual({
            description:
                'When a scheduled job last computed the result; null for a result computed on request or not computed yet',
            example: expect.any(Date),
        });
        expect(
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.shape.metadata.meta()
        ).toEqual({
            description: 'Threshold the detector applied',
            example: { nearLockoutMinAttempt: 3 },
        });
        expect(
            AnalyticAnomalyFailedLoginSpikeSummaryResponseSchema.shape.metadata.shape.nearLockoutMinAttempt.meta()
        ).toEqual({
            description: 'Failed attempts counted as near lockout',
            example: 3,
        });
    });
});
