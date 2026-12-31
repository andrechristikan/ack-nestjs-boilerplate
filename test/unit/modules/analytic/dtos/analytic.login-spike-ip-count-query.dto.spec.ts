import { AnalyticLoginSpikeIpCountQuerySchema } from '@modules/analytic/dtos/analytic.login-spike-ip-count-query.dto';

describe('AnalyticLoginSpikeIpCountQuerySchema', () => {
    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticLoginSpikeIpCountQuerySchema.parse([
            { n: 1, undeclared: 'extra' },
        ]);

        expect(result).toEqual([{ n: 1 }]);
    });

    it('refuses a payload with 0.n of the wrong type', () => {
        const result = AnalyticLoginSpikeIpCountQuerySchema.safeParse([
            { n: 'text' },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [0, 'n'], code: 'invalid_type' }),
        ]);
    });
});
