import { AnalyticBlockedUsersResponseSchema } from '@modules/analytic/dtos/response/analytic.blocked-users.response.dto';

describe('AnalyticBlockedUsersResponseSchema', () => {
    const row = { trend: 3, current: 5 };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticBlockedUsersResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticBlockedUsersResponseSchema.parse({
            ...row,
            emails: ['user@example.com'],
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticBlockedUsersResponseSchema.shape.trend.meta()).toEqual({
            description: 'Users blocked inside the requested window',
            example: expect.any(Number),
        });
        expect(AnalyticBlockedUsersResponseSchema.shape.current.meta()).toEqual(
            {
                description: 'Users blocked at the time of the request',
                example: expect.any(Number),
            }
        );
    });
});
