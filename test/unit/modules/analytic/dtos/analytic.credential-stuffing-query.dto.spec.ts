import { AnalyticCredentialStuffingQuerySchema } from '@modules/analytic/dtos/analytic.credential-stuffing-query.dto';

describe('AnalyticCredentialStuffingQuerySchema', () => {
    const row = { ipAddress: 'ipAddress-1', uniqueUsers: 1, failCount: 2 };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticCredentialStuffingQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with a null 0.failCount', () => {
        const result = AnalyticCredentialStuffingQuerySchema.safeParse([
            { ...row, failCount: null },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'failCount'],
                code: 'invalid_type',
            }),
        ]);
    });
});
