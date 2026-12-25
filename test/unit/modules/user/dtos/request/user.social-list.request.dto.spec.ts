import { UserSocialListRequestSchema } from '@modules/user/dtos/request/user.social-list.request.dto';
import { EnumUserSocialCursorOrderBy } from '@modules/user/enums/user.enum';

describe('UserSocialListRequestSchema', () => {
    it('parses cursor, perPage, and orderBy', () => {
        const result = UserSocialListRequestSchema.parse({
            cursor: 'eyJpZCI6IjE2In0',
            perPage: 20,
            orderBy: 'latest',
        });

        expect(result).toEqual({
            cursor: 'eyJpZCI6IjE2In0',
            perPage: 20,
            orderBy: 'latest',
        });
    });

    it('parses with no field set', () => {
        const result = UserSocialListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('rejects search', () => {
        expect(
            UserSocialListRequestSchema.safeParse({ search: 'x' }).error?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('keeps the preset names in the orderBy description', () => {
        expect(
            UserSocialListRequestSchema.shape.orderBy.meta()?.description
        ).toContain(Object.values(EnumUserSocialCursorOrderBy).join(', '));
    });

    it('accepts an empty orderBy so the default preset applies', () => {
        expect(
            UserSocialListRequestSchema.safeParse({ orderBy: '' }).success
        ).toBe(true);
    });

    it.each(['unknownPreset', 'createdAt', 'latest:asc'])(
        'rejects the orderBy %s',
        orderBy => {
            expect(
                UserSocialListRequestSchema.safeParse({ orderBy }).error?.issues
            ).toEqual([
                expect.objectContaining({
                    path: ['orderBy'],
                    code: 'invalid_union',
                }),
            ]);
        }
    );

    it('declares the description and example of every field', () => {
        expect(UserSocialListRequestSchema.shape.cursor.meta()).toEqual({
            description:
                'The pagination cursor returned from the previous request',
            example:
                'io9mYCW27uEJ71dxE4regQ.bBxY9VoJIDlj9122.yqPmXbUIwNz8_fRnl6Tk6H3aTTYkWvRuvM6z8UOn8uAi0ADM09R3Dps_SKciuf9fmfJ6WYvZK0funT0ompmg1jWmMX84kCRcZUnm4cFq1LCfDbVhyyxd3_o6wWQu3VxXf02675zFzQ8cWhrQGVoZkNsGfSfC82zZPgcLO2t_6f_3rqM-AqLpukEGIPkkPsXEaBQB3oeNofuOQitKU3jei3ZfxvXoNfBTUidMpsbIbt06.lp71i4NZZsnn5AISvLzyAw',
        });
        expect(UserSocialListRequestSchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(UserSocialListRequestSchema.shape.orderBy.meta()).toEqual({
            description:
                'Sort preset name. Available presets: latest. An empty or absent value uses `latest`.',
            example: 'latest',
        });
    });
});
