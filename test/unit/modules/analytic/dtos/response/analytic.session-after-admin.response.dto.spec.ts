import { AnalyticSessionAfterAdminResponseSchema } from '@modules/analytic/dtos/response/analytic.session-after-admin.response.dto';

describe('AnalyticSessionAfterAdminResponseSchema', () => {
    const revokedAt = new Date('2026-01-02T03:04:05.000Z');
    const loginAt = new Date('2026-01-02T04:04:05.000Z');

    const row = {
        userId: 'user-1',
        revokedAt,
        loginAt,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticSessionAfterAdminResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('rejects a loginAt that is not a Date', () => {
        const result = AnalyticSessionAfterAdminResponseSchema.safeParse({
            ...row,
            loginAt: loginAt.toISOString(),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['loginAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticSessionAfterAdminResponseSchema.parse({
            ...row,
            sessionId: 'session-1',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticSessionAfterAdminResponseSchema.shape.userId.meta()
        ).toEqual({
            description: 'Identifier of the user who logged back in',
            example: expect.any(String),
        });
        expect(
            AnalyticSessionAfterAdminResponseSchema.shape.revokedAt.meta()
        ).toEqual({
            description: 'When the admin revoked the session',
            example: expect.any(Date),
        });
        expect(
            AnalyticSessionAfterAdminResponseSchema.shape.loginAt.meta()
        ).toEqual({
            description: 'When the user logged in after the revoke',
            example: expect.any(Date),
        });
    });
});
