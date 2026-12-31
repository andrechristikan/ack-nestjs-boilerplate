import { AnalyticDeviceProliferationQuerySchema } from '@modules/analytic/dtos/analytic.device-proliferation-query.dto';

describe('AnalyticDeviceProliferationQuerySchema', () => {
    const row = {
        avg: 1,
        stdDev: 2,
        userId: 'userId-1',
        deviceCount: 3,
        zScore: 4,
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticDeviceProliferationQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('parses the statistics of a result with no user', () => {
        const result = AnalyticDeviceProliferationQuerySchema.parse([
            { ...row, userId: null, deviceCount: null, zScore: null },
        ]);

        expect(result).toEqual([{ avg: 1, stdDev: 2, userId: null }]);
    });

    it('refuses a user with no device count', () => {
        const result = AnalyticDeviceProliferationQuerySchema.safeParse([
            { ...row, deviceCount: null },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [0], code: 'invalid_union' }),
        ]);
    });
});
