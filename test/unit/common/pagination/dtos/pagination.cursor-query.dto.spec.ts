import { PaginationDefaultMaxSearchLength } from '@common/pagination/constants/pagination.constant';
import { PaginationCursorQuerySchema } from '@common/pagination/dtos/pagination.cursor-query.dto';

describe('PaginationCursorQuerySchema', () => {
    const payload = { cursor: 'eyJpZCI6IjE2In0', perPage: 20 };

    it('parses a payload into exactly the declared fields', () => {
        const result = PaginationCursorQuerySchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty object when every field is omitted', () => {
        const result = PaginationCursorQuerySchema.parse({});

        expect(result).toEqual({});
    });

    it('coerces a numeric string perPage into an integer', () => {
        const result = PaginationCursorQuerySchema.parse({
            ...payload,
            perPage: '20',
        });

        expect(result).toEqual(payload);
    });

    it('rejects a non-integer perPage', () => {
        const result = PaginationCursorQuerySchema.safeParse({ perPage: 1.5 });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['perPage'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = PaginationCursorQuerySchema.safeParse({
            ...payload,
            page: 1,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts search', () => {
        const result = PaginationCursorQuerySchema.safeParse({
            search: 'jane',
        });

        expect(result.success).toBe(true);
    });

    it.each(['createdAt:desc', ['createdAt:desc', 'name:asc'], 1])(
        'rejects an orderBy of %s because a list DTO declares its own allow-list',
        orderBy => {
            const result = PaginationCursorQuerySchema.safeParse({ orderBy });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: [],
                    code: 'unrecognized_keys',
                }),
            ]);
        }
    );

    it('trims a padded search', () => {
        const result = PaginationCursorQuerySchema.parse({
            search: '  jane  ',
        });

        expect(result).toEqual({ search: 'jane' });
    });

    it('accepts a search of exactly the maximum length', () => {
        const search = 'a'.repeat(PaginationDefaultMaxSearchLength);

        const result = PaginationCursorQuerySchema.safeParse({ search });

        expect(result.success).toBe(true);
    });

    it('rejects a search longer than the maximum length', () => {
        const search = 'a'.repeat(PaginationDefaultMaxSearchLength + 1);

        const result = PaginationCursorQuerySchema.safeParse({ search });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['search'], code: 'too_big' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(PaginationCursorQuerySchema.shape.cursor.meta()).toEqual({
            description:
                'The pagination cursor returned from the previous request',
            example:
                'io9mYCW27uEJ71dxE4regQ.bBxY9VoJIDlj9122.yqPmXbUIwNz8_fRnl6Tk6H3aTTYkWvRuvM6z8UOn8uAi0ADM09R3Dps_SKciuf9fmfJ6WYvZK0funT0ompmg1jWmMX84kCRcZUnm4cFq1LCfDbVhyyxd3_o6wWQu3VxXf02675zFzQ8cWhrQGVoZkNsGfSfC82zZPgcLO2t_6f_3rqM-AqLpukEGIPkkPsXEaBQB3oeNofuOQitKU3jei3ZfxvXoNfBTUidMpsbIbt06.lp71i4NZZsnn5AISvLzyAw',
        });
        expect(PaginationCursorQuerySchema.shape.perPage.meta()).toEqual({
            description: 'Data per page, max 100',
            example: 20,
        });
        expect(PaginationCursorQuerySchema.shape.search.meta()).toEqual({
            description:
                'Search query, case-insensitive, partial match, max 100 characters',
            example: '',
        });
    });
});
