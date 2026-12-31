import { AnalyticSessionAfterAdminQuerySchema } from '@modules/analytic/dtos/analytic.session-after-admin-query.dto';

describe('AnalyticSessionAfterAdminQuerySchema', () => {
    const row = {
        userId: 'userId-1',
        revokedAt: new Date('2026-01-02T03:04:05.000Z'),
        loginAt: new Date('2026-01-02T03:05:05.000Z'),
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticSessionAfterAdminQuerySchema.parse([
            { ...row, id: 'activityLogId-1' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with a null 0.loginAt', () => {
        const result = AnalyticSessionAfterAdminQuerySchema.safeParse([
            { ...row, loginAt: null },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'loginAt'],
                code: 'invalid_type',
            }),
        ]);
    });
});
