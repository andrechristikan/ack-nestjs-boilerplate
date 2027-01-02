import { AnalyticLoginSpikeIpResponseSchema } from '@modules/analytic/dtos/response/analytic.login-spike-ip.response.dto';

describe('AnalyticLoginSpikeIpResponseSchema', () => {
    const row = {
        ipAddress: '10.0.0.1',
        uniqueUsers: 12,
        attempts: 340,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticLoginSpikeIpResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticLoginSpikeIpResponseSchema.parse({
            ...row,
            userAgent: 'curl',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticLoginSpikeIpResponseSchema.shape.ipAddress.meta()
        ).toEqual({
            description: 'IP address the login attempts came from',
            example: expect.any(String),
        });
        expect(
            AnalyticLoginSpikeIpResponseSchema.shape.uniqueUsers.meta()
        ).toEqual({
            description: 'Number of distinct users the IP address attempted',
            example: expect.any(Number),
        });
        expect(
            AnalyticLoginSpikeIpResponseSchema.shape.attempts.meta()
        ).toEqual({
            description: 'Number of login attempts from the IP address',
            example: expect.any(Number),
        });
    });
});
