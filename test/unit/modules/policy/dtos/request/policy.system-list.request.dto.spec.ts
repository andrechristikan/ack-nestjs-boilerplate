import { PolicySystemListRequestSchema } from '@modules/policy/dtos/request/policy.system-list.request.dto';
import { EnumPolicyCursorOrderBy } from '@modules/policy/enums/policy.enum';

describe('PolicySystemListRequestSchema', () => {
    const payload = {
        cursor: 'eyJpZCI6IjE2In0',
        perPage: 20,
        orderBy: 'latest',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = PolicySystemListRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty object so the default preset applies', () => {
        const result = PolicySystemListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('accepts an empty orderBy so the default preset applies', () => {
        const result = PolicySystemListRequestSchema.parse({ orderBy: '' });

        expect(result).toEqual({ orderBy: '' });
    });

    it.each(['unknownPreset', 'subject', 'latest:asc'])(
        'rejects the orderBy %s',
        orderBy => {
            expect(
                PolicySystemListRequestSchema.safeParse({ orderBy }).error
                    ?.issues
            ).toEqual([
                expect.objectContaining({
                    path: ['orderBy'],
                    code: 'invalid_union',
                }),
            ]);
        }
    );

    it('rejects search', () => {
        expect(
            PolicySystemListRequestSchema.safeParse({ search: 'x' }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(PolicySystemListRequestSchema.shape.cursor.meta()).toEqual({
            description:
                'The pagination cursor returned from the previous request',
            example:
                'io9mYCW27uEJ71dxE4regQ.bBxY9VoJIDlj9122.yqPmXbUIwNz8_fRnl6Tk6H3aTTYkWvRuvM6z8UOn8uAi0ADM09R3Dps_SKciuf9fmfJ6WYvZK0funT0ompmg1jWmMX84kCRcZUnm4cFq1LCfDbVhyyxd3_o6wWQu3VxXf02675zFzQ8cWhrQGVoZkNsGfSfC82zZPgcLO2t_6f_3rqM-AqLpukEGIPkkPsXEaBQB3oeNofuOQitKU3jei3ZfxvXoNfBTUidMpsbIbt06.lp71i4NZZsnn5AISvLzyAw',
        });
        expect(PolicySystemListRequestSchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(PolicySystemListRequestSchema.shape.orderBy.meta()).toEqual({
            description:
                'Sort preset name. Available presets: latest. An empty or absent value uses `latest`.',
            example: EnumPolicyCursorOrderBy.latest,
        });
    });
});
