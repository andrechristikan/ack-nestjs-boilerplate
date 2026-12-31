import { AnalyticSnapshotListQuerySchema } from '@modules/analytic/dtos/analytic.snapshot-list-query.dto';

describe('AnalyticSnapshotListQuerySchema', () => {
    const row = {
        computedAt: new Date('2026-01-02T03:04:05.000Z'),
        total: 3,
        id: 'itemId-1',
        data: { userId: 'userId-1' },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = AnalyticSnapshotListQuerySchema.parse([
            { ...row, undeclared: 'extra' },
        ]);

        expect(result).toEqual([row]);
    });

    it('parses the total of an empty page', () => {
        const result = AnalyticSnapshotListQuerySchema.parse([
            { ...row, id: null, data: null },
        ]);

        expect(result).toEqual([
            { computedAt: row.computedAt, total: 3, id: null },
        ]);
    });

    it('refuses a payload with a null 0.computedAt', () => {
        const result = AnalyticSnapshotListQuerySchema.safeParse([
            { ...row, computedAt: null },
        ]);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [0], code: 'invalid_union' }),
        ]);
    });
});
