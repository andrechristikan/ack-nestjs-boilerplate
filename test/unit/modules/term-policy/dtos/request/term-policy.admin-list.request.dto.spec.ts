import { TermPolicyAdminListRequestSchema } from '@modules/term-policy/dtos/request/term-policy.admin-list.request.dto';
import { EnumTermPolicyOrderBy } from '@modules/term-policy/enums/term-policy.enum';

describe('TermPolicyAdminListRequestSchema', () => {
    it('parses a payload into exactly the declared fields', () => {
        const payload = {
            page: 1,
            perPage: 20,
            orderBy: 'latest',
            type: 'privacy',
            status: 'draft',
        };

        const result = TermPolicyAdminListRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty payload with every field optional', () => {
        const result = TermPolicyAdminListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('coerces page and perPage to numbers', () => {
        const result = TermPolicyAdminListRequestSchema.parse({
            page: '2',
            perPage: '10',
        });

        expect(result).toEqual({ page: 2, perPage: 10 });
    });

    it('rejects an undeclared key', () => {
        const result = TermPolicyAdminListRequestSchema.safeParse({
            search: 'x',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts a type of 256 characters and rejects one of 257', () => {
        expect(() =>
            TermPolicyAdminListRequestSchema.parse({ type: 'a'.repeat(256) })
        ).not.toThrow();
        const result = TermPolicyAdminListRequestSchema.safeParse({
            type: 'a'.repeat(257),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['type'], code: 'too_big' }),
        ]);
    });

    it('accepts a status of 256 characters and rejects one of 257', () => {
        expect(() =>
            TermPolicyAdminListRequestSchema.parse({ status: 'a'.repeat(256) })
        ).not.toThrow();
        const result = TermPolicyAdminListRequestSchema.safeParse({
            status: 'a'.repeat(257),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['status'], code: 'too_big' }),
        ]);
    });

    it('keeps the preset names in the orderBy description', () => {
        expect(
            TermPolicyAdminListRequestSchema.shape.orderBy.meta()?.description
        ).toContain(Object.values(EnumTermPolicyOrderBy).join(', '));
    });

    it.each(Object.values(EnumTermPolicyOrderBy))(
        'accepts the preset %s',
        orderBy => {
            expect(
                TermPolicyAdminListRequestSchema.safeParse({ orderBy }).success
            ).toBe(true);
        }
    );

    it('accepts an empty orderBy so the default preset applies', () => {
        expect(
            TermPolicyAdminListRequestSchema.safeParse({ orderBy: '' }).success
        ).toBe(true);
    });

    it.each([
        'unknownPreset',
        'createdAt:desc',
        'latest:asc',
        'default',
        'createdAt',
        'publishedAt',
        'version',
    ])('rejects the orderBy %s', orderBy => {
        expect(
            TermPolicyAdminListRequestSchema.safeParse({ orderBy }).error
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
            TermPolicyAdminListRequestSchema.safeParse({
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
        expect(TermPolicyAdminListRequestSchema.shape.page.meta()).toEqual({
            description: 'page number, max 20',
            example: 1,
        });
        expect(TermPolicyAdminListRequestSchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(TermPolicyAdminListRequestSchema.shape.orderBy.meta()).toEqual({
            description:
                'Sort preset name. Available presets: latest, recentlyPublished, latestVersion. An empty or absent value uses `latest`.',
            example: 'latest',
        });
        expect(TermPolicyAdminListRequestSchema.shape.type.meta()).toEqual({
            description: 'Filter by type, at most 256 characters',
            example: '',
        });
        expect(TermPolicyAdminListRequestSchema.shape.status.meta()).toEqual({
            description: 'Filter by status, at most 256 characters',
            example: '',
        });
    });
});
