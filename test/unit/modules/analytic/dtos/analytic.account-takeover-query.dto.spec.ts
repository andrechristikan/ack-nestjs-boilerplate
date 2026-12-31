import { AnalyticAccountTakeoverQuerySchema } from '@modules/analytic/dtos/analytic.account-takeover-query.dto';

describe('AnalyticAccountTakeoverQuerySchema', () => {
    const row = {
        userId: 'userId-1',
        passwordChangedAt: new Date('2026-01-02T03:04:05.000Z'),
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticAccountTakeoverQuerySchema.parse([
            { ...row, id: 'passwordHistoryId-1' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with a null 0.passwordChangedAt', () => {
        const result = AnalyticAccountTakeoverQuerySchema.safeParse([
            { ...row, passwordChangedAt: null },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'passwordChangedAt'],
                code: 'invalid_type',
            }),
        ]);
    });
});
