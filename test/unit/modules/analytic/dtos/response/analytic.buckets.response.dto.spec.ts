import { AnalyticBucketsResponseSchema } from '@modules/analytic/dtos/response/analytic.buckets.response.dto';

describe('AnalyticBucketsResponseSchema', () => {
    const row = { buckets: [{ key: 'email', count: 42 }] };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticBucketsResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticBucketsResponseSchema.parse({
            ...row,
            email: 'user@example.com',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticBucketsResponseSchema.shape.buckets.meta()).toEqual({
            description: 'Counted buckets of the distribution',
            example: [{ key: 'email', count: 42 }],
        });
        expect(
            AnalyticBucketsResponseSchema.shape.buckets.element.shape.key.meta()
        ).toEqual({
            description: 'Label the bucket counts',
            example: expect.any(String),
        });
        expect(
            AnalyticBucketsResponseSchema.shape.buckets.element.shape.count.meta()
        ).toEqual({
            description: 'Number of rows in the bucket',
            example: expect.any(Number),
        });
    });
});
