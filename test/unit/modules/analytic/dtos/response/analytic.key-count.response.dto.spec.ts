import { AnalyticKeyCountResponseSchema } from '@modules/analytic/dtos/response/analytic.key-count.response.dto';

describe('AnalyticKeyCountResponseSchema', () => {
    const row = {
        key: '10.0.0.1',
        count: 42,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticKeyCountResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticKeyCountResponseSchema.parse({
            ...row,
            email: 'user@example.com',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticKeyCountResponseSchema.shape.key.meta()).toEqual({
            description:
                'Value the detection groups on, such as an IP or a domain',
            example: expect.any(String),
        });
        expect(AnalyticKeyCountResponseSchema.shape.count.meta()).toEqual({
            description: 'Number of rows sharing the key',
            example: expect.any(Number),
        });
    });
});
