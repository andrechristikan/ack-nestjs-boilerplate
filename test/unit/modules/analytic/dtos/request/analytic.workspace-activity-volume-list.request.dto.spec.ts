import { AnalyticWorkspaceActivityVolumeListRequestSchema } from '@modules/analytic/dtos/request/analytic.workspace-activity-volume-list.request.dto';
import { EnumAnalyticCountOrderBy } from '@modules/analytic/enums/analytic.enum';

describe('AnalyticWorkspaceActivityVolumeListRequestSchema', () => {
    const startDate: Date = new Date('2026-01-01T00:00:00.000Z');
    const endDate: Date = new Date('2026-02-01T00:00:00.000Z');
    const range = { startDate, endDate };

    it('parses page, perPage, and the date range', () => {
        const result = AnalyticWorkspaceActivityVolumeListRequestSchema.parse({
            page: 1,
            perPage: 20,
            startDate,
            endDate,
        });

        expect(result).toEqual({
            page: 1,
            perPage: 20,
            startDate,
            endDate,
        });
    });

    it('coerces ISO strings into Date values', () => {
        const result = AnalyticWorkspaceActivityVolumeListRequestSchema.parse({
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
        });

        expect(result).toEqual({ startDate, endDate });
    });

    it('rejects an undeclared key', () => {
        const result =
            AnalyticWorkspaceActivityVolumeListRequestSchema.safeParse({
                startDate,
                endDate,
                extra: true,
            });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('rejects search', () => {
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.safeParse({
                ...range,
                search: 'x',
            }).error?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('parses a sent orderBy', () => {
        const result = AnalyticWorkspaceActivityVolumeListRequestSchema.parse({
            ...range,
            orderBy: 'mostCount',
        });

        expect(result).toMatchObject({ orderBy: 'mostCount' });
    });

    it('keeps the preset names in the orderBy description', () => {
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.shape.orderBy.meta()
                ?.description
        ).toContain(Object.values(EnumAnalyticCountOrderBy).join(', '));
    });

    it.each(Object.values(EnumAnalyticCountOrderBy))(
        'accepts the preset %s',
        orderBy => {
            expect(
                AnalyticWorkspaceActivityVolumeListRequestSchema.safeParse({
                    ...range,
                    orderBy,
                }).success
            ).toBe(true);
        }
    );

    it('accepts an empty orderBy so the default preset applies', () => {
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.safeParse({
                ...range,
                orderBy: '',
            }).success
        ).toBe(true);
    });

    it.each([
        'unknownPreset',
        'createdAt:desc',
        'mostCount:asc',
        'default',
        'createdAt',
        'count',
    ])('rejects the orderBy %s', orderBy => {
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.safeParse({
                ...range,
                orderBy,
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['orderBy'],
                code: 'invalid_union',
            }),
        ]);
    });

    it('rejects a repeated orderBy', () => {
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.safeParse({
                ...range,
                orderBy: ['mostCount', 'mostCount'],
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['orderBy'],
                code: 'invalid_union',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.shape.page.meta()
        ).toEqual({ description: 'page number, max 20', example: 1 });
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.shape.perPage.meta()
        ).toEqual({ description: 'Data per page, max 100', example: 20 });
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.shape.orderBy.meta()
        ).toEqual({
            description:
                'Sort preset name. Available presets: mostCount. An empty or absent value uses `mostCount`.',
            example: 'mostCount',
        });
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.shape.startDate.meta()
        ).toEqual({
            description: 'Range start (inclusive)',
            example: '2026-01-01T00:00:00.000Z',
        });
        expect(
            AnalyticWorkspaceActivityVolumeListRequestSchema.shape.endDate.meta()
        ).toEqual({
            description:
                'Range end (exclusive); the range cannot exceed the maximum window',
            example: '2026-02-01T00:00:00.000Z',
        });
    });
});
