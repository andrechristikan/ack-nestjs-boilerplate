import { TermPolicyPublicListRequestSchema } from '@modules/term-policy/dtos/request/term-policy.public-list.request.dto';
import { EnumTermPolicyOrderBy } from '@modules/term-policy/enums/term-policy.enum';

describe('TermPolicyPublicListRequestSchema', () => {
    it('parses a payload into exactly the declared fields', () => {
        const payload = {
            cursor: 'eyJpZCI6IjEifQ',
            perPage: 20,
            orderBy: 'latest',
            type: 'privacy',
        };

        const result = TermPolicyPublicListRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty payload with every field optional', () => {
        const result = TermPolicyPublicListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('rejects an undeclared key', () => {
        const result = TermPolicyPublicListRequestSchema.safeParse({
            status: 'draft',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('rejects search', () => {
        expect(
            TermPolicyPublicListRequestSchema.safeParse({ search: 'x' }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts a type of 256 characters and rejects one of 257', () => {
        expect(() =>
            TermPolicyPublicListRequestSchema.parse({ type: 'a'.repeat(256) })
        ).not.toThrow();
        const result = TermPolicyPublicListRequestSchema.safeParse({
            type: 'a'.repeat(257),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['type'], code: 'too_big' }),
        ]);
    });

    it('keeps the preset names in the orderBy description', () => {
        expect(
            TermPolicyPublicListRequestSchema.shape.orderBy.meta()?.description
        ).toContain(Object.values(EnumTermPolicyOrderBy).join(', '));
    });

    it.each(Object.values(EnumTermPolicyOrderBy))(
        'accepts the preset %s',
        orderBy => {
            expect(
                TermPolicyPublicListRequestSchema.safeParse({ orderBy }).success
            ).toBe(true);
        }
    );

    it('accepts an empty orderBy so the default preset applies', () => {
        expect(
            TermPolicyPublicListRequestSchema.safeParse({ orderBy: '' }).success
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
            TermPolicyPublicListRequestSchema.safeParse({ orderBy }).error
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
            TermPolicyPublicListRequestSchema.safeParse({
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
        expect(TermPolicyPublicListRequestSchema.shape.cursor.meta()).toEqual({
            description:
                'The pagination cursor returned from the previous request',
            example:
                'io9mYCW27uEJ71dxE4regQ.bBxY9VoJIDlj9122.yqPmXbUIwNz8_fRnl6Tk6H3aTTYkWvRuvM6z8UOn8uAi0ADM09R3Dps_SKciuf9fmfJ6WYvZK0funT0ompmg1jWmMX84kCRcZUnm4cFq1LCfDbVhyyxd3_o6wWQu3VxXf02675zFzQ8cWhrQGVoZkNsGfSfC82zZPgcLO2t_6f_3rqM-AqLpukEGIPkkPsXEaBQB3oeNofuOQitKU3jei3ZfxvXoNfBTUidMpsbIbt06.lp71i4NZZsnn5AISvLzyAw',
        });
        expect(TermPolicyPublicListRequestSchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(TermPolicyPublicListRequestSchema.shape.orderBy.meta()).toEqual({
            description:
                'Sort preset name. Available presets: latest, recentlyPublished, latestVersion. An empty or absent value uses `latest`.',
            example: 'latest',
        });
        expect(TermPolicyPublicListRequestSchema.shape.type.meta()).toEqual({
            description: 'Filter by type, at most 256 characters',
            example: '',
        });
    });
});
