import { FeatureFlagAdminListRequestSchema } from '@modules/feature-flag/dtos/request/feature-flag.admin-list.request.dto';
import { FeatureFlagDefaultAvailableSearch } from '@modules/feature-flag/constants/feature-flag.list.constant';
import { EnumFeatureFlagOrderBy } from '@modules/feature-flag/enums/feature-flag.enum';

describe('FeatureFlagAdminListRequestSchema', () => {
    it('parses page, perPage, search, and a string orderBy', () => {
        const result = FeatureFlagAdminListRequestSchema.parse({
            page: 1,
            perPage: 20,
            search: 'login',
            orderBy: 'latest',
        });

        expect(result).toEqual({
            page: 1,
            perPage: 20,
            search: 'login',
            orderBy: 'latest',
        });
    });

    it('parses an empty query', () => {
        const result = FeatureFlagAdminListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('rejects an undeclared key', () => {
        const result = FeatureFlagAdminListRequestSchema.safeParse({
            extra: true,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('keeps the module search description', () => {
        expect(
            FeatureFlagAdminListRequestSchema.shape.search.meta()?.description
        ).toContain(FeatureFlagDefaultAvailableSearch.join(', '));
    });

    it('keeps the preset names in the orderBy description', () => {
        expect(
            FeatureFlagAdminListRequestSchema.shape.orderBy.meta()?.description
        ).toContain(Object.values(EnumFeatureFlagOrderBy).join(', '));
    });

    it.each(Object.values(EnumFeatureFlagOrderBy))(
        'accepts the preset %s',
        orderBy => {
            expect(
                FeatureFlagAdminListRequestSchema.safeParse({ orderBy }).success
            ).toBe(true);
        }
    );

    it('accepts an empty orderBy so the default preset applies', () => {
        expect(
            FeatureFlagAdminListRequestSchema.safeParse({ orderBy: '' }).success
        ).toBe(true);
    });

    it.each([
        'unknownPreset',
        'createdAt:desc',
        'latest:asc',
        'default',
        'createdAt',
    ])('rejects the orderBy %s', orderBy => {
        expect(
            FeatureFlagAdminListRequestSchema.safeParse({ orderBy }).error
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
            FeatureFlagAdminListRequestSchema.safeParse({
                orderBy: ['latest', 'latest'],
            }).error?.issues
        ).toEqual([
            expect.objectContaining({
                path: ['orderBy'],
                code: 'invalid_union',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(FeatureFlagAdminListRequestSchema.shape.page.meta()).toEqual({
            description: 'page number, max 20',
            example: 1,
        });
        expect(FeatureFlagAdminListRequestSchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(FeatureFlagAdminListRequestSchema.shape.search.meta()).toEqual({
            description:
                'Search query, available fields: key. Search is case-insensitive and support partial match.',
            example: '',
        });
        expect(FeatureFlagAdminListRequestSchema.shape.orderBy.meta()).toEqual({
            description:
                'Sort preset name. Available presets: latest, key. An empty or absent value uses `latest`.',
            example: EnumFeatureFlagOrderBy.latest,
        });
    });
});
