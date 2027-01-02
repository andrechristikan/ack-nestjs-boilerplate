import { NotificationUserSettingListRequestSchema } from '@modules/notification/dtos/request/notification.user-setting-list.request.dto';

describe('NotificationUserSettingListRequestSchema', () => {
    const payload = {
        cursor: 'eyJpZCI6IjE2In0',
        perPage: 20,
        orderBy: 'latest',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = NotificationUserSettingListRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty object so the default preset applies', () => {
        const result = NotificationUserSettingListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('accepts an empty orderBy so the default preset applies', () => {
        const result = NotificationUserSettingListRequestSchema.parse({
            orderBy: '',
        });

        expect(result).toEqual({ orderBy: '' });
    });

    it.each(['search', 'page'])('rejects the undeclared key %s', key => {
        expect(
            NotificationUserSettingListRequestSchema.safeParse({
                ...payload,
                [key]: '1',
            }).error?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it.each(['unknownPreset', 'createdAt', 'latest:asc'])(
        'rejects the orderBy %s',
        orderBy => {
            expect(
                NotificationUserSettingListRequestSchema.safeParse({ orderBy })
                    .error?.issues
            ).toEqual([
                expect.objectContaining({
                    path: ['orderBy'],
                    code: 'invalid_union',
                }),
            ]);
        }
    );

    it('declares the description and example of every field', () => {
        expect(
            NotificationUserSettingListRequestSchema.shape.cursor.meta()
        ).toEqual({
            description:
                'The pagination cursor returned from the previous request',
            example:
                'io9mYCW27uEJ71dxE4regQ.bBxY9VoJIDlj9122.yqPmXbUIwNz8_fRnl6Tk6H3aTTYkWvRuvM6z8UOn8uAi0ADM09R3Dps_SKciuf9fmfJ6WYvZK0funT0ompmg1jWmMX84kCRcZUnm4cFq1LCfDbVhyyxd3_o6wWQu3VxXf02675zFzQ8cWhrQGVoZkNsGfSfC82zZPgcLO2t_6f_3rqM-AqLpukEGIPkkPsXEaBQB3oeNofuOQitKU3jei3ZfxvXoNfBTUidMpsbIbt06.lp71i4NZZsnn5AISvLzyAw',
        });
        expect(
            NotificationUserSettingListRequestSchema.shape.perPage.meta()
        ).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(
            NotificationUserSettingListRequestSchema.shape.orderBy.meta()
        ).toEqual({
            description:
                'Sort preset name. Available presets: latest. An empty or absent value uses `latest`.',
            example: 'latest',
        });
    });
});
