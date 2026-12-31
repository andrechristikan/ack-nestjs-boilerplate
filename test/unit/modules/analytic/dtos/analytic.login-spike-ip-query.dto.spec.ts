import { AnalyticLoginSpikeIpQuerySchema } from '@modules/analytic/dtos/analytic.login-spike-ip-query.dto';

describe('AnalyticLoginSpikeIpQuerySchema', () => {
    const row = { ipAddress: 'ipAddress-1', uniqueUsers: 1, attempts: 2 };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticLoginSpikeIpQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with a null 0.attempts', () => {
        const result = AnalyticLoginSpikeIpQuerySchema.safeParse([
            { ...row, attempts: null },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'attempts'],
                code: 'invalid_type',
            }),
        ]);
    });
});
