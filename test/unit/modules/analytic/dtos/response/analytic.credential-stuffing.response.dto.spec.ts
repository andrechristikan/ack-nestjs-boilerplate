import { AnalyticCredentialStuffingResponseSchema } from '@modules/analytic/dtos/response/analytic.credential-stuffing.response.dto';

describe('AnalyticCredentialStuffingResponseSchema', () => {
    const row = {
        ipAddress: '10.0.0.1',
        uniqueUsers: 25,
        failCount: 180,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticCredentialStuffingResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticCredentialStuffingResponseSchema.parse({
            ...row,
            email: 'user@example.com',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticCredentialStuffingResponseSchema.shape.ipAddress.meta()
        ).toEqual({
            description: 'IP address the failed logins came from',
            example: expect.any(String),
        });
        expect(
            AnalyticCredentialStuffingResponseSchema.shape.uniqueUsers.meta()
        ).toEqual({
            description: 'Number of distinct accounts the IP address attempted',
            example: expect.any(Number),
        });
        expect(
            AnalyticCredentialStuffingResponseSchema.shape.failCount.meta()
        ).toEqual({
            description: 'Number of failed logins from the IP address',
            example: expect.any(Number),
        });
    });
});
