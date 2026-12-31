import { EnumPaginationOrderDirectionType } from '@common/pagination/enums/pagination.enum';
import { Prisma } from '@generated/prisma-client/client';
import { AnalyticSqlUtil } from '@modules/analytic/utils/analytic.sql.util';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';

describe('AnalyticSqlUtil', () => {
    const range = {
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: new Date('2026-02-01T00:00:00.000Z'),
    };
    const thresholds = { minDistanceKm: 500, maxDeltaInMs: 3600000 };

    let util: AnalyticSqlUtil;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [AnalyticSqlUtil],
        }).compile();

        util = module.get(AnalyticSqlUtil);
    });

    describe('toDate', () => {
        it('binds the date and reads it as UTC whatever the session time zone', () => {
            const result = util.toDate(range.startDate);

            expect(result.text).toBe("($1::timestamptz AT TIME ZONE 'UTC')");
            expect(result.values).toEqual([range.startDate]);
        });
    });

    describe('orderBy', () => {
        it('quotes each column, keeps the order of the terms, and ends with the tiebreak ascending', () => {
            const result = util.orderBy(
                [
                    { uniqueUsers: EnumPaginationOrderDirectionType.desc },
                    { attempts: EnumPaginationOrderDirectionType.asc },
                ],
                'ipAddress',
                null
            );

            expect(result.text).toBe(
                '"uniqueUsers" DESC, "attempts" ASC, "ipAddress" ASC'
            );
            expect(result.values).toEqual([]);
        });

        it('prefixes each column with the alias', () => {
            const result = util.orderBy(
                [{ value: EnumPaginationOrderDirectionType.desc }],
                'id',
                'p'
            );

            expect(result.text).toBe('p."value" DESC, p."id" ASC');
        });

        it('does not repeat a tiebreak a term already names', () => {
            const result = util.orderBy(
                [{ ipAddress: EnumPaginationOrderDirectionType.desc }],
                'ipAddress',
                null
            );

            expect(result.text).toBe('"ipAddress" DESC');
        });

        it('writes where nulls go when the term says so', () => {
            const result = util.orderBy(
                [
                    {
                        occurredAt: {
                            sort: EnumPaginationOrderDirectionType.desc,
                            nulls: Prisma.NullsOrder.last,
                        },
                    },
                ],
                'id',
                null
            );

            expect(result.text).toBe('"occurredAt" DESC NULLS LAST, "id" ASC');
        });

        it('returns the tiebreak alone for no terms', () => {
            const result = util.orderBy([], 'id', null);

            expect(result.text).toBe('"id" ASC');
        });
    });

    describe('groupOrder', () => {
        it('orders by the count, then by the grouped column ascending', () => {
            const result = util.groupOrder(
                [{ tokenCount: EnumPaginationOrderDirectionType.desc }],
                'tokenCount'
            );

            expect(result).toEqual([
                { isCount: true, direction: 'desc' },
                { isCount: false, direction: 'asc' },
            ]);
        });

        it('orders by the grouped column alone for a term on any other field', () => {
            const result = util.groupOrder(
                [{ key: EnumPaginationOrderDirectionType.desc }],
                'count'
            );

            expect(result).toEqual([{ isCount: false, direction: 'desc' }]);
        });

        it('takes the direction of a term that also places nulls', () => {
            const result = util.groupOrder(
                [
                    {
                        count: {
                            sort: EnumPaginationOrderDirectionType.desc,
                            nulls: Prisma.NullsOrder.last,
                        },
                    },
                ],
                'count'
            );

            expect(result).toEqual([
                { isCount: true, direction: 'desc' },
                { isCount: false, direction: 'asc' },
            ]);
        });
    });

    describe('page', () => {
        it('returns the sorted, limited page of the source', () => {
            const source = Prisma.sql`SELECT ${7} AS count`;

            const result = util.page(
                source,
                {
                    orderBy: [{ count: EnumPaginationOrderDirectionType.desc }],
                    skip: 20,
                    limit: 10,
                },
                'key'
            );

            const text = result.text.replace(/\s+/g, ' ').trim();

            expect(text).toBe(
                'SELECT * FROM (SELECT $1 AS count) source ORDER BY "count" DESC, "key" ASC LIMIT $2 OFFSET $3'
            );
            expect(result.values).toEqual([7, 10, 20]);
        });
    });

    describe('impossibleTravel', () => {
        it('binds the window and both thresholds', () => {
            const result = util.impossibleTravel(range, thresholds);

            expect(result.values).toEqual([
                range.startDate,
                range.endDate,
                thresholds.minDistanceKm,
                thresholds.maxDeltaInMs,
            ]);
        });

        it('leaves out a pair with a missing coordinate', () => {
            const result = util.impossibleTravel(range, thresholds);

            const text = result.text.replace(/\s+/g, ' ');

            expect(text).toContain(
                'num_nulls(lat, lng, "previousLat", "previousLng") = 0'
            );
        });

        it('compares each session with the previous one of the same user in creation order', () => {
            const result = util.impossibleTravel(range, thresholds);

            const text = result.text.replace(/\s+/g, ' ');

            expect(text).toContain(
                'WINDOW w AS (PARTITION BY "userId" ORDER BY "createdAt", id)'
            );
        });
    });
});
