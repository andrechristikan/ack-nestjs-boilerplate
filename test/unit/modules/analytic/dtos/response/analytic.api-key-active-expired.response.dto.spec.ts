import { AnalyticApiKeyActiveExpiredResponseSchema } from '@modules/analytic/dtos/response/analytic.api-key-active-expired.response.dto';

describe('AnalyticApiKeyActiveExpiredResponseSchema', () => {
    const row = { active: 6, expired: 1, inactive: 2 };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticApiKeyActiveExpiredResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticApiKeyActiveExpiredResponseSchema.parse({
            ...row,
            hash: 'api-key-hash',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticApiKeyActiveExpiredResponseSchema.shape.active.meta()
        ).toEqual({
            description: 'API keys still usable',
            example: expect.any(Number),
        });
        expect(
            AnalyticApiKeyActiveExpiredResponseSchema.shape.expired.meta()
        ).toEqual({
            description: 'Enabled API keys past their expiry',
            example: expect.any(Number),
        });
        expect(
            AnalyticApiKeyActiveExpiredResponseSchema.shape.inactive.meta()
        ).toEqual({
            description: 'API keys switched off',
            example: expect.any(Number),
        });
    });
});
