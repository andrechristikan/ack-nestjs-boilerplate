import { AnalyticVerificationFunnelResponseSchema } from '@modules/analytic/dtos/response/analytic.verification-funnel.response.dto';

describe('AnalyticVerificationFunnelResponseSchema', () => {
    const row = {
        email: { used: 1, unused: 2, total: 3, rate: 0.33 },
        mobile: { used: 4, unused: 1, total: 5, rate: 0.8 },
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticVerificationFunnelResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticVerificationFunnelResponseSchema.parse({
            ...row,
            token: 'verification-token',
        });

        expect(result).toEqual(row);
    });

    it('describes the rate on a 0-100 scale', () => {
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.email.shape.rate.meta()
                ?.description
        ).toContain('0-100');
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.mobile.shape.rate.meta()
                ?.description
        ).toContain('0-100');
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.email.meta()
        ).toEqual({
            description: 'Email verification funnel of the window',
            example: { used: 80, unused: 20, total: 100, rate: 80 },
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.email.shape.used.meta()
        ).toEqual({
            description: 'Verification tokens used',
            example: expect.any(Number),
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.email.shape.unused.meta()
        ).toEqual({
            description: 'Verification tokens never used',
            example: expect.any(Number),
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.email.shape.total.meta()
        ).toEqual({
            description: 'Verification tokens issued',
            example: expect.any(Number),
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.email.shape.rate.meta()
        ).toEqual({
            description: 'Used divided by total, as a percentage between 0-100',
            example: expect.any(Number),
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.mobile.meta()
        ).toEqual({
            description: 'Mobile verification funnel of the window',
            example: { used: 40, unused: 60, total: 100, rate: 40 },
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.mobile.shape.used.meta()
        ).toEqual({
            description: 'Verification tokens used',
            example: expect.any(Number),
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.mobile.shape.unused.meta()
        ).toEqual({
            description: 'Verification tokens never used',
            example: expect.any(Number),
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.mobile.shape.total.meta()
        ).toEqual({
            description: 'Verification tokens issued',
            example: expect.any(Number),
        });
        expect(
            AnalyticVerificationFunnelResponseSchema.shape.mobile.shape.rate.meta()
        ).toEqual({
            description: 'Used divided by total, as a percentage between 0-100',
            example: expect.any(Number),
        });
    });
});
