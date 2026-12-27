import { AnalyticSnapshotBucketsResponseSchema } from '@modules/analytic/dtos/response/analytic.snapshot-buckets.response.dto';

describe('AnalyticSnapshotBucketsResponseSchema', () => {
    const buckets = [{ key: 'email', count: 42 }];

    it('parses computedAt as a date', () => {
        const computedAt = new Date('2026-01-01T00:00:00.000Z');

        const result = AnalyticSnapshotBucketsResponseSchema.parse({
            buckets,
            computedAt,
        });

        expect(result).toEqual({ buckets, computedAt });
    });

    it('parses computedAt as null', () => {
        const result = AnalyticSnapshotBucketsResponseSchema.parse({
            buckets,
            computedAt: null,
        });

        expect(result).toEqual({ buckets, computedAt: null });
    });

    it('rejects a missing computedAt', () => {
        const result = AnalyticSnapshotBucketsResponseSchema.safeParse({
            buckets,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['computedAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticSnapshotBucketsResponseSchema.shape.buckets.meta()
        ).toEqual({
            description: 'Counted buckets of the distribution',
            example: [{ key: 'email', count: 42 }],
        });
        expect(
            AnalyticSnapshotBucketsResponseSchema.shape.buckets.element.shape.key.meta()
        ).toEqual({
            description: 'Label the bucket counts',
            example: expect.any(String),
        });
        expect(
            AnalyticSnapshotBucketsResponseSchema.shape.buckets.element.shape.count.meta()
        ).toEqual({
            description: 'Number of rows in the bucket',
            example: expect.any(Number),
        });
        expect(
            AnalyticSnapshotBucketsResponseSchema.shape.computedAt.meta()
        ).toEqual({
            description:
                'When the stored buckets were computed; null before the first run',
            example: expect.any(Date),
        });
    });
});
