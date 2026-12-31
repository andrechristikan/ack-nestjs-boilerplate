import { AnalyticAuthSessionsGroupQuerySchema } from '@modules/analytic/dtos/analytic.auth-sessions-group-query.dto';

describe('AnalyticAuthSessionsGroupQuerySchema', () => {
    const row = { key: 'IT', count: 2 };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticAuthSessionsGroupQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('parses a null key', () => {
        const result = AnalyticAuthSessionsGroupQuerySchema.parse([
            { ...row, key: null },
        ]);

        expect(result).toEqual([{ ...row, key: null }]);
    });

    it('refuses a payload with 0.key of the wrong type', () => {
        const result = AnalyticAuthSessionsGroupQuerySchema.safeParse([
            { ...row, key: 123 },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'key'],
                code: 'invalid_type',
            }),
        ]);
    });
});
