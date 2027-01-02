import { EnumDevicePlatform } from '@generated/prisma-client/client';
import { AnalyticDevicePlatformPipelineSchema } from '@modules/analytic/dtos/analytic.device-platform-pipeline.dto';

describe('AnalyticDevicePlatformPipelineSchema', () => {
    const payload = [
        { _id: EnumDevicePlatform.ios, count: 2, undeclared: 'extra' },
    ];
    const expected = [{ _id: EnumDevicePlatform.ios, count: 2 }];

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticDevicePlatformPipelineSchema.parse(payload);

        expect(result).toEqual(expected);
    });

    it('refuses a payload with 0._id outside EnumDevicePlatform', () => {
        const result = AnalyticDevicePlatformPipelineSchema.safeParse([
            { _id: 'desktop', count: 2 },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, '_id'],
                code: 'invalid_value',
            }),
        ]);
    });
});
