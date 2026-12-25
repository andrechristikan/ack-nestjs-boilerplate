import { AnalyticLockoutResponseSchema } from '@modules/analytic/dtos/response/analytic.lockout.response.dto';

describe('AnalyticLockoutResponseSchema', () => {
    const row = { failed: 6, maxAttempt: 3 };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticLockoutResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticLockoutResponseSchema.parse({
            ...row,
            emails: ['user@example.com'],
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticLockoutResponseSchema.shape.failed.meta()).toEqual({
            description: 'Failed login attempts inside the window',
            example: expect.any(Number),
        });
        expect(AnalyticLockoutResponseSchema.shape.maxAttempt.meta()).toEqual({
            description: 'Configured attempts before an account is locked out',
            example: 5,
        });
    });
});
