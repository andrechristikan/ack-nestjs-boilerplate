import { AnalyticForgotPasswordConversionResponseSchema } from '@modules/analytic/dtos/response/analytic.forgot-password-conversion.response.dto';

describe('AnalyticForgotPasswordConversionResponseSchema', () => {
    const row = { created: 5, used: 2, rate: 0.4 };

    it('parses a row into exactly the declared fields', () => {
        const result =
            AnalyticForgotPasswordConversionResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticForgotPasswordConversionResponseSchema.parse({
            ...row,
            token: 'secret-token',
        });

        expect(result).toEqual(row);
    });

    it('describes the rate on a 0-100 scale', () => {
        expect(
            AnalyticForgotPasswordConversionResponseSchema.shape.rate.meta()
                ?.description
        ).toContain('0-100');
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticForgotPasswordConversionResponseSchema.shape.created.meta()
        ).toEqual({
            description: 'Forgot-password tokens issued inside the window',
            example: expect.any(Number),
        });
        expect(
            AnalyticForgotPasswordConversionResponseSchema.shape.used.meta()
        ).toEqual({
            description: 'Forgot-password tokens used inside the window',
            example: expect.any(Number),
        });
        expect(
            AnalyticForgotPasswordConversionResponseSchema.shape.rate.meta()
        ).toEqual({
            description:
                'Used divided by created, as a percentage between 0-100',
            example: expect.any(Number),
        });
    });
});
