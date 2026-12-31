import { AnalyticAuthConcurrentSessionsQuerySchema } from '@modules/analytic/dtos/analytic.auth-concurrent-sessions-query.dto';

describe('AnalyticAuthConcurrentSessionsQuerySchema', () => {
    const row = { bucket: 1, count: 2 };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticAuthConcurrentSessionsQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with 0.count of the wrong type', () => {
        const result = AnalyticAuthConcurrentSessionsQuerySchema.safeParse([
            { ...row, count: 'text' },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'count'],
                code: 'invalid_type',
            }),
        ]);
    });
});
