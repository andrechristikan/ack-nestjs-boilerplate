import { AnalyticTermPolicyAcceptanceRateResponseSchema } from '@modules/analytic/dtos/response/analytic.term-policy-acceptance-rate.response.dto';

describe('AnalyticTermPolicyAcceptanceRateResponseSchema', () => {
    const row = { acceptances: 4, users: 8, published: 2, rate: 0.5 };

    it('parses a row into exactly the declared fields', () => {
        const result =
            AnalyticTermPolicyAcceptanceRateResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticTermPolicyAcceptanceRateResponseSchema.parse({
            ...row,
            userIds: ['user-1'],
        });

        expect(result).toEqual(row);
    });

    it('describes the rate on a 0-100 scale', () => {
        expect(
            AnalyticTermPolicyAcceptanceRateResponseSchema.shape.rate.meta()
                ?.description
        ).toContain('0-100');
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticTermPolicyAcceptanceRateResponseSchema.shape.acceptances.meta()
        ).toEqual({
            description:
                'Acceptance rows recorded for the latest published versions',
            example: expect.any(Number),
        });
        expect(
            AnalyticTermPolicyAcceptanceRateResponseSchema.shape.users.meta()
        ).toEqual({
            description: 'Users expected to accept',
            example: expect.any(Number),
        });
        expect(
            AnalyticTermPolicyAcceptanceRateResponseSchema.shape.published.meta()
        ).toEqual({
            description: 'Required term policy types with a published version',
            example: expect.any(Number),
        });
        expect(
            AnalyticTermPolicyAcceptanceRateResponseSchema.shape.rate.meta()
        ).toEqual({
            description:
                'Acceptances divided by the expected total, as a percentage between 0-100',
            example: expect.any(Number),
        });
    });
});
