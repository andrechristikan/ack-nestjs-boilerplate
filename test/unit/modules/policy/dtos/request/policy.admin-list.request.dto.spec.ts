import { PolicyAdminListRequestSchema } from '@modules/policy/dtos/request/policy.admin-list.request.dto';
import { EnumPolicyOrderBy } from '@modules/policy/enums/policy.enum';

describe('PolicyAdminListRequestSchema', () => {
    const payload = {
        page: 1,
        perPage: 20,
        orderBy: 'subject',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = PolicyAdminListRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty object so the default preset applies', () => {
        const result = PolicyAdminListRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('accepts an empty orderBy so the default preset applies', () => {
        const result = PolicyAdminListRequestSchema.parse({ orderBy: '' });

        expect(result).toEqual({ orderBy: '' });
    });

    it.each(['unknownPreset', 'latest', 'subject:asc'])(
        'rejects the orderBy %s',
        orderBy => {
            expect(
                PolicyAdminListRequestSchema.safeParse({ orderBy }).error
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
            PolicyAdminListRequestSchema.safeParse({ search: 'x' }).error
                ?.issues
        ).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(PolicyAdminListRequestSchema.shape.page.meta()).toEqual({
            description: 'page number, max 20',
            example: 1,
        });
        expect(PolicyAdminListRequestSchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(PolicyAdminListRequestSchema.shape.orderBy.meta()).toEqual({
            description:
                'Sort preset name. Available presets: subject. An empty or absent value uses `subject`.',
            example: EnumPolicyOrderBy.subject,
        });
    });
});
