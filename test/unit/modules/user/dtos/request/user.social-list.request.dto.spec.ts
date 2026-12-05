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
});
