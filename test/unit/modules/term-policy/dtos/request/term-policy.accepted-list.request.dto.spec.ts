import { TermPolicyAcceptedListRequestSchema } from '@modules/term-policy/dtos/request/term-policy.accepted-list.request.dto';
import { EnumTermPolicyAcceptanceOrderBy } from '@modules/term-policy/enums/term-policy.enum';

describe('TermPolicyAcceptedListRequestSchema', () => {
    it('parses a payload into exactly the declared fields', () => {
        const payload = {
            cursor: 'eyJpZCI6IjEifQ',
            perPage: 20,
            orderBy: 'latest',
        };

        const result = TermPolicyAcceptedListRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty payload with every field optional', () => {
        const result = TermPolicyAcceptedListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('coerces perPage to a number', () => {
        const result = TermPolicyAcceptedListRequestSchema.parse({
            perPage: '10',
        });

        expect(result).toEqual({ perPage: 10 });
    });

    it('rejects an undeclared key', () => {
        const result = TermPolicyAcceptedListRequestSchema.safeParse({
            search: 'x',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('keeps the preset names in the orderBy description', () => {
        expect(
            TermPolicyAcceptedListRequestSchema.shape.orderBy.meta()
                ?.description
        ).toContain(Object.values(EnumTermPolicyAcceptanceOrderBy).join(', '));
    });

    it.each(Object.values(EnumTermPolicyAcceptanceOrderBy))(
        'accepts the preset %s',
        orderBy => {
            expect(
                TermPolicyAcceptedListRequestSchema.safeParse({ orderBy })
                    .success
            ).toBe(true);
        }
    );

    it('accepts an empty orderBy so the default preset applies', () => {
        expect(
            TermPolicyAcceptedListRequestSchema.safeParse({ orderBy: '' })
                .success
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
            TermPolicyAcceptedListRequestSchema.safeParse({ orderBy }).error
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
            TermPolicyAcceptedListRequestSchema.safeParse({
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
        expect(TermPolicyAcceptedListRequestSchema.shape.cursor.meta()).toEqual(
            {
                description:
                    'The pagination cursor returned from the previous request',
                example:
                    'io9mYCW27uEJ71dxE4regQ.bBxY9VoJIDlj9122.yqPmXbUIwNz8_fRnl6Tk6H3aTTYkWvRuvM6z8UOn8uAi0ADM09R3Dps_SKciuf9fmfJ6WYvZK0funT0ompmg1jWmMX84kCRcZUnm4cFq1LCfDbVhyyxd3_o6wWQu3VxXf02675zFzQ8cWhrQGVoZkNsGfSfC82zZPgcLO2t_6f_3rqM-AqLpukEGIPkkPsXEaBQB3oeNofuOQitKU3jei3ZfxvXoNfBTUidMpsbIbt06.lp71i4NZZsnn5AISvLzyAw',
            }
        );
        expect(
            TermPolicyAcceptedListRequestSchema.shape.perPage.meta()
        ).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(
            TermPolicyAcceptedListRequestSchema.shape.orderBy.meta()
        ).toEqual({
            description:
                'Sort preset name. Available presets: latest. An empty or absent value uses `latest`.',
            example: 'latest',
        });
    });
});
