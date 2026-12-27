import { PaginationOrderByQuerySchema } from '@common/pagination/dtos/pagination.order-by-query.dto';

describe('PaginationOrderByQuerySchema', () => {
    it('parses a payload into exactly the declared fields', () => {
        const payload = { orderBy: 'newest' };

        const result = PaginationOrderByQuerySchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty object when orderBy is omitted', () => {
        const result = PaginationOrderByQuerySchema.parse({});

        expect(result).toEqual({});
    });

    it('declares the description and example of every field', () => {
        expect(PaginationOrderByQuerySchema.shape.orderBy.meta()).toEqual({
            description: 'Sort preset name of the list',
            example: 'latest',
        });
    });
});
