import { AnalyticSnapshotListRequestSchema } from '@modules/analytic/dtos/request/analytic.snapshot-list.request.dto';
import { EnumAnalyticSnapshotOrderBy } from '@modules/analytic/enums/analytic.enum';

describe('AnalyticSnapshotListRequestSchema', () => {
    it('parses page, perPage, and orderBy', () => {
        const result = AnalyticSnapshotListRequestSchema.parse({
            page: 1,
            perPage: 20,
            orderBy: 'highestValue',
        });

        expect(result).toEqual({
            page: 1,
            perPage: 20,
            orderBy: 'highestValue',
        });
    });

    it('parses an empty object', () => {
        expect(AnalyticSnapshotListRequestSchema.parse({})).toEqual({});
    });

    it('rejects an undeclared key', () => {
        const result = AnalyticSnapshotListRequestSchema.safeParse({
            page: 1,
            extra: true,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('rejects search, windowMs, and the date range', () => {
        expect(
            AnalyticSnapshotListRequestSchema.safeParse({ search: 'x' }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
        expect(
            AnalyticSnapshotListRequestSchema.safeParse({ windowMs: 1000 })
                .error?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
        expect(
            AnalyticSnapshotListRequestSchema.safeParse({
                startDate: '2026-01-01T00:00:00.000Z',
            }).error?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it.each([
        'unknownField:asc',
        'runId:asc',
        'userCount:desc',
        'value:',
        'value:DESC',
        'value:up',
    ])('rejects the orderBy %s', orderBy => {
        expect(
            AnalyticSnapshotListRequestSchema.safeParse({ orderBy }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['orderBy'],
                code: 'invalid_union',
            }),
        ]);
    });

    it('keeps the preset names in the orderBy description', () => {
        expect(
            AnalyticSnapshotListRequestSchema.shape.orderBy.meta()?.description
        ).toContain(Object.values(EnumAnalyticSnapshotOrderBy).join(', '));
    });

    it.each(Object.values(EnumAnalyticSnapshotOrderBy))(
        'accepts the preset %s',
        orderBy => {
            expect(
                AnalyticSnapshotListRequestSchema.safeParse({ orderBy }).success
            ).toBe(true);
        }
    );

    it('accepts an empty orderBy so the default preset applies', () => {
        expect(
            AnalyticSnapshotListRequestSchema.safeParse({ orderBy: '' }).success
        ).toBe(true);
    });

    it.each([
        'unknownPreset',
        'createdAt:desc',
        'highestValue:asc',
        'default',
        'createdAt',
        'value',
        'occurredAt',
        'recent',
    ])('rejects the orderBy %s', orderBy => {
        expect(
            AnalyticSnapshotListRequestSchema.safeParse({ orderBy }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['orderBy'],
                code: 'invalid_union',
            }),
        ]);
    });

    it('rejects a repeated orderBy', () => {
        expect(
            AnalyticSnapshotListRequestSchema.safeParse({
                orderBy: ['highestValue', 'highestValue'],
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['orderBy'],
                code: 'invalid_union',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticSnapshotListRequestSchema.shape.page.meta()).toEqual({
            description: 'page number, max 20',
            example: 1,
        });
        expect(AnalyticSnapshotListRequestSchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(AnalyticSnapshotListRequestSchema.shape.orderBy.meta()).toEqual({
            description:
                'Sort preset name. Available presets: highestValue, key. An empty or absent value uses `highestValue`.',
            example: 'highestValue',
        });
    });
});
