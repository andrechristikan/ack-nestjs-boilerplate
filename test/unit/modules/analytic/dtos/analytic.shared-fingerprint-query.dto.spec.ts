import { AnalyticSharedFingerprintQuerySchema } from '@modules/analytic/dtos/analytic.shared-fingerprint-query.dto';

describe('AnalyticSharedFingerprintQuerySchema', () => {
    const row = {
        fingerprint: 'fingerprint-1',
        userCount: 2,
        userIds: ['userId-1', 'userId-2'],
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticSharedFingerprintQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('refuses a payload with 0.userIds.0 of the wrong type', () => {
        const result = AnalyticSharedFingerprintQuerySchema.safeParse([
            { ...row, userIds: [123] },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: [0, 'userIds', 0],
                code: 'invalid_type',
            }),
        ]);
    });
});
