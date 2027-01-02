import { TermPolicyPendingListRequestSchema } from '@modules/term-policy/dtos/request/term-policy.pending-list.request.dto';

describe('TermPolicyPendingListRequestSchema', () => {
    const payload = {
        cursor: 'eyJpZCI6IjEifQ',
        perPage: 20,
        orderBy: 'latest',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = TermPolicyPendingListRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty object so the default preset applies', () => {
        const result = TermPolicyPendingListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it.each(['latest', 'recentlyPublished', 'latestVersion', ''])(
        'accepts the orderBy "%s"',
        orderBy => {
            const result = TermPolicyPendingListRequestSchema.parse({
                orderBy,
            });

            expect(result).toEqual({ orderBy });
        }
    );

    it.each(['search', 'type', 'page'])(
        'rejects the undeclared key %s',
        key => {
            expect(
                TermPolicyPendingListRequestSchema.safeParse({
                    ...payload,
                    [key]: '1',
                }).error?.issues
            ).toEqual([
                expect.objectContaining({
                    path: [],
                    code: 'unrecognized_keys',
                }),
            ]);
        }
    );

    it.each(['unknownPreset', 'createdAt', 'latest:asc'])(
        'rejects the orderBy %s',
        orderBy => {
            expect(
                TermPolicyPendingListRequestSchema.safeParse({ orderBy }).error
                    ?.issues
            ).toEqual([
                expect.objectContaining({
                    path: ['orderBy'],
                    code: 'invalid_union',
                }),
            ]);
        }
    );

    it('declares the description and example of every field', () => {
        expect(TermPolicyPendingListRequestSchema.shape.cursor.meta()).toEqual({
            description:
                'The pagination cursor returned from the previous request',
            example:
                'io9mYCW27uEJ71dxE4regQ.bBxY9VoJIDlj9122.yqPmXbUIwNz8_fRnl6Tk6H3aTTYkWvRuvM6z8UOn8uAi0ADM09R3Dps_SKciuf9fmfJ6WYvZK0funT0ompmg1jWmMX84kCRcZUnm4cFq1LCfDbVhyyxd3_o6wWQu3VxXf02675zFzQ8cWhrQGVoZkNsGfSfC82zZPgcLO2t_6f_3rqM-AqLpukEGIPkkPsXEaBQB3oeNofuOQitKU3jei3ZfxvXoNfBTUidMpsbIbt06.lp71i4NZZsnn5AISvLzyAw',
        });
        expect(TermPolicyPendingListRequestSchema.shape.perPage.meta()).toEqual(
            {
                description: 'Data per page, max 100',
                example: 20,
            }
        );
        expect(TermPolicyPendingListRequestSchema.shape.orderBy.meta()).toEqual(
            {
                description:
                    'Sort preset name. Available presets: latest, recentlyPublished, latestVersion. An empty or absent value uses `latest`.',
                example: 'latest',
            }
        );
    });
});
