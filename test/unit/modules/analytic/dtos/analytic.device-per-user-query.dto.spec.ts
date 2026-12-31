import { AnalyticDevicePerUserQuerySchema } from '@modules/analytic/dtos/analytic.device-per-user-query.dto';

describe('AnalyticDevicePerUserQuerySchema', () => {
    const row = { bucket: 1, count: 2 };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticDevicePerUserQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with 0.bucket of the wrong type', () => {
        const result = AnalyticDevicePerUserQuerySchema.safeParse([
            { ...row, bucket: 'text' },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'bucket'],
                code: 'invalid_type',
            }),
        ]);
    });
});
