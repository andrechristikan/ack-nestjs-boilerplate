import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { ResponsePaginationMetadataSchema } from '@common/response/dtos/response.pagination-metadata.dto';

describe('ResponsePaginationMetadataSchema', () => {
    const base = {
        language: EnumMessageLanguage.en,
        timestamp: '2026-01-01T00:00:00.000Z',
        timezone: 'Asia/Jakarta',
        version: '1',
        repoVersion: '1.0.0',
        requestId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
        correlationId: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
        perPage: 20,
        hasNext: true,
        hasPrevious: false,
        orderBy: 'latest',
        availableSearch: ['name'],
        availableOrderBy: ['latest', 'name'],
        type: EnumPaginationType.offset,
    };

    it('parses the required cursor-shaped fields with every optional field omitted', () => {
        const result = ResponsePaginationMetadataSchema.parse(base);

        expect(result).toEqual(base);
    });

    it('parses every offset and cursor optional field alongside the base fields', () => {
        const payload = {
            ...base,
            search: 'jane',
            filters: { active: true, count: 3 },
            page: 1,
            totalPage: 5,
            count: 100,
            nextPage: 2,
            previousPage: 1,
            nextCursor: 'eyJpZCI6IjE2In0',
            previousCursor: 'eyJpZCI6IjEifQ',
        };

        const result = ResponsePaginationMetadataSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = ResponsePaginationMetadataSchema.parse({
            ...base,
            secret: 'token',
        });

        expect(result).toEqual(base);
        expect(result).not.toHaveProperty('secret');
    });

    it('rejects a missing required field', () => {
        const { perPage: _perPage, ...incomplete } = base;

        const result = ResponsePaginationMetadataSchema.safeParse(incomplete);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['perPage'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an orderBy array of term objects', () => {
        const result = ResponsePaginationMetadataSchema.safeParse({
            ...base,
            orderBy: [{ createdAt: 'desc' }],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['orderBy'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an availableOrderBy array of term objects', () => {
        const result = ResponsePaginationMetadataSchema.safeParse({
            ...base,
            availableOrderBy: [{ createdAt: 'desc' }],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['availableOrderBy', 0],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects a type outside the pagination enum', () => {
        const result = ResponsePaginationMetadataSchema.safeParse({
            ...base,
            type: 'bogus',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['type'], code: 'invalid_value' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(ResponsePaginationMetadataSchema.shape.language.meta()).toEqual({
            description: 'Language of the response message',
            example: EnumMessageLanguage.en,
        });
        expect(ResponsePaginationMetadataSchema.shape.timestamp.meta()).toEqual(
            {
                description: 'Timestamp of the response as an ISO-8601 string',
                example: '2022-08-10T14:22:17.231+07:00',
            }
        );
        expect(ResponsePaginationMetadataSchema.shape.timezone.meta()).toEqual({
            description: 'Timezone of the response',
            example: 'Asia/Jakarta',
        });
        expect(ResponsePaginationMetadataSchema.shape.version.meta()).toEqual({
            description: 'Version of the API',
            example: '1',
        });
        expect(
            ResponsePaginationMetadataSchema.shape.repoVersion.meta()
        ).toEqual({
            description: 'Repository version of the application',
            example: '1.0.0',
        });
        expect(ResponsePaginationMetadataSchema.shape.requestId.meta()).toEqual(
            {
                description: 'Unique ID of this request',
                example: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
            }
        );
        expect(
            ResponsePaginationMetadataSchema.shape.correlationId.meta()
        ).toEqual({
            description: 'Correlation ID for distributed tracing',
            example: '01966c9a-2b8d-7000-a957-4e1c1de0c8f7',
        });
        expect(ResponsePaginationMetadataSchema.shape.search.meta()).toEqual({
            description: 'Active search query string.',
            example: expect.any(String),
        });
        expect(ResponsePaginationMetadataSchema.shape.filters.meta()).toEqual({
            description: 'Active filter conditions applied to the query.',
            example: {},
        });
        expect(ResponsePaginationMetadataSchema.shape.perPage.meta()).toEqual({
            description: 'Number of items per page.',
            example: 20,
        });
        expect(ResponsePaginationMetadataSchema.shape.page.meta()).toEqual({
            description:
                'Current page number. Present only for offset pagination.',
            example: 1,
        });
        expect(ResponsePaginationMetadataSchema.shape.totalPage.meta()).toEqual(
            {
                description:
                    'Total number of pages. Present only for offset pagination.',
                example: 5,
            }
        );
        expect(ResponsePaginationMetadataSchema.shape.count.meta()).toEqual({
            description: 'Total number of matching records.',
            example: 100,
        });
        expect(ResponsePaginationMetadataSchema.shape.nextPage.meta()).toEqual({
            description:
                'Next page number. Present only for offset pagination when hasNext is true.',
            example: 2,
        });
        expect(
            ResponsePaginationMetadataSchema.shape.previousPage.meta()
        ).toEqual({
            description:
                'Previous page number. Present only for offset pagination when hasPrevious is true.',
            example: 1,
        });
        expect(
            ResponsePaginationMetadataSchema.shape.nextCursor.meta()
        ).toEqual({
            description:
                'Encoded cursor token for the next page. Present only for cursor pagination when hasNext is true.',
            example: expect.any(String),
        });
        expect(
            ResponsePaginationMetadataSchema.shape.previousCursor.meta()
        ).toEqual({
            description:
                'Encoded cursor token for the previous page. Reserved for future use.',
            example: expect.any(String),
        });
        expect(ResponsePaginationMetadataSchema.shape.hasNext.meta()).toEqual({
            description: 'Indicates whether a next page exists.',
            example: true,
        });
        expect(
            ResponsePaginationMetadataSchema.shape.hasPrevious.meta()
        ).toEqual({
            description:
                'Indicates whether a previous page exists. Always false for cursor pagination.',
            example: false,
        });
        expect(ResponsePaginationMetadataSchema.shape.orderBy.meta()).toEqual({
            description: 'Name of the sort preset applied to the query.',
            example: 'latest',
        });
        expect(
            ResponsePaginationMetadataSchema.shape.availableSearch.meta()
        ).toEqual({
            description: 'Fields available for search.',
            example: ['name'],
        });
        expect(
            ResponsePaginationMetadataSchema.shape.availableOrderBy.meta()
        ).toEqual({
            description: 'Sort preset names the list accepts.',
            example: ['latest', 'name'],
        });
        expect(ResponsePaginationMetadataSchema.shape.type.meta()).toEqual({
            description: 'Pagination strategy used for this response.',
            example: EnumPaginationType.offset,
        });
        expect(
            ResponsePaginationMetadataSchema.shape.computedAt.meta()
        ).toEqual({
            description:
                'When the stored result behind a generated list was computed. Absent before its first run and on any other list.',
            example: expect.any(Date),
        });
    });
});
