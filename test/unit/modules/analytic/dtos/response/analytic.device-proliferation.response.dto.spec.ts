import { AnalyticDeviceProliferationResponseSchema } from '@modules/analytic/dtos/response/analytic.device-proliferation.response.dto';

describe('AnalyticDeviceProliferationResponseSchema', () => {
    const row = {
        userId: 'user-1',
        deviceCount: 9,
        zScore: 3.4,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticDeviceProliferationResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticDeviceProliferationResponseSchema.parse({
            ...row,
            email: 'user@example.com',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticDeviceProliferationResponseSchema.shape.userId.meta()
        ).toEqual({
            description: 'Identifier of the user holding the devices',
            example: expect.any(String),
        });
        expect(
            AnalyticDeviceProliferationResponseSchema.shape.deviceCount.meta()
        ).toEqual({
            description: 'Number of devices owned by the user',
            example: expect.any(Number),
        });
        expect(
            AnalyticDeviceProliferationResponseSchema.shape.zScore.meta()
        ).toEqual({
            description:
                'Standard deviations the device count sits above the mean',
            example: expect.any(Number),
        });
    });
});
