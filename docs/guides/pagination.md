---
title: Pagination Guide
description: Build an offset or cursor list route end to end, from the sort presets and the list schema to the repository read and the response decorator.
---

# Pagination Guide

Add a list route to your feature module, paged by cursor or by offset. Check which scope the route lives under first, because the scope picks the strategy.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Add a cursor list route](#add-a-cursor-list-route)
    - [Add an offset list route](#add-an-offset-list-route)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Pagination][ref-doc-concept-pagination]: how offset, cursor, the keyset, and the presets work
- [Pagination Reference][ref-doc-reference-pagination]: the limits, the query parameters, the metadata, and the filter helpers
- [Schema Guide][ref-doc-guide-schema]: the response schema of the item
- [API Documentation Guide][ref-doc-guide-api-documentation]: the description that names the presets
- [HTTP Contract Reference][ref-doc-reference-http-contract]: the envelope and the metadata fields of the answers shown under Check the result

## Prerequisites

- The Prisma model the list reads, and its repository ([Database][ref-doc-concept-database]).
- The strategy of the route. A route under `/admin` pages by offset, and a route of any other scope pages by cursor.
- For a cursor route, sort fields that are immutable, never null on a row the route returns, and not an enum.
- A response schema for one item, and the item type the repository returns.

## Steps

Start with the first task, which builds a cursor route end to end: the cursor list of roles for the system scope. The second shows what you change for an offset route.

### Add a cursor list route

1. Add the preset enum to `src/modules/<module>/enums/<module>.enum.ts`. Each member is the name a client sends, and a preset name says what its order means (`src/modules/role/enums/role.enum.ts`):

    ```typescript
    export enum EnumRoleOrderBy {
        latest = 'latest',
        name = 'name',
    }
    ```

2. Add the search fields, the presets, the filter's allowed values, and the cursor scope to `src/modules/<module>/constants/<module>.list.constant.ts`. The preset constant is keyed by the enum and checked against the model's scalar fields. `RoleDefaultType` is the list of values the `type` filter accepts, here every member of `EnumRoleType`. The cursor scope is one constant per cursor route, and its value equals its name (`src/modules/role/constants/role.list.constant.ts`):

    ```typescript
    export const RoleDefaultAvailableSearch = [
        Prisma.RoleScalarFieldEnum.name,
    ] as const satisfies ReadonlyArray<Prisma.RoleScalarFieldEnum>;

    // ...
    export const RoleOrderBy = {
        [EnumRoleOrderBy.latest]: [
            {
                [Prisma.RoleScalarFieldEnum.createdAt]:
                    EnumPaginationOrderDirectionType.desc,
            },
        ],
        [EnumRoleOrderBy.name]: [
            {
                [Prisma.RoleScalarFieldEnum.name]:
                    EnumPaginationOrderDirectionType.asc,
            },
        ],
    } as const satisfies IPaginationOrderByPresets<
        Prisma.RoleScalarFieldEnum,
        EnumRoleOrderBy
    >;

    // ...
    export const RoleDefaultType = Object.values(EnumRoleType);

    // ...
    export const RoleSystemListCursorScope = 'RoleSystemListCursorScope';
    ```

    Every field of every preset on a cursor route is immutable, never null, and not an enum. The strategy comes from the scope of the route (Prerequisites), so a cursor route has no preset on a mutable field such as `updatedAt`, and only an offset route sorts one. The `name` preset meets the rule: `RoleUpdateRequestSchema` takes `description` and `type` only, so a role's name never changes.

3. Write the list request schema in `dtos/request/<module>.<scope>-list.request.dto.ts`. It extends `PaginationCursorQuerySchema`, which carries `cursor`, `perPage`, and `search`. It names the search fields in the `search` meta, declares `orderBy` as the preset enum or an empty string, and adds the filters, each with an upper bound (`src/modules/role/dtos/request/role.system-list.request.dto.ts`):

    ```typescript
    export const RoleSystemListRequestSchema =
        PaginationCursorQuerySchema.extend({
            search: PaginationCursorQuerySchema.shape.search.meta({
                description: `Search query, available fields: ${RoleDefaultAvailableSearch.join(', ')}. Search is case-insensitive and support partial match.`,
                example: '',
            }),
            orderBy: z
                .union([z.enum(EnumRoleOrderBy), z.literal('')])
                .optional()
                .meta({
                    description: `Sort preset name. Available presets: ${Object.values(EnumRoleOrderBy).join(', ')}. An empty or absent value uses \`${EnumRoleOrderBy.latest}\`.`,
                    example: EnumRoleOrderBy.latest,
                }),
            type: z
                .string()
                .max(PaginationMaxFilterLength)
                .optional()
                .meta({
                    description: `Filter by type, comma-delimited, at most ${PaginationMaxFilterLength} characters`,
                    example: '',
                }),
        });
    ```

    A list with no search field drops it with `.omit({ search: true })`.

4. Add the repository read. It takes the params the use case produced, `IPaginationQueryCursorParams`, merges the search `where` with the filter fragment the use case passed, and passes the Prisma delegate of its model. Pass `select` or `include`, never both (`src/modules/role/repositories/role.repository.ts`):

    ```typescript
    async findWithPaginationCursorBySystem(
        { where, ...params }: IPaginationQueryCursorParams,
        type: Record<string, IPaginationIn> | null
    ): Promise<IResponsePaginationReturn<IRoleWithPolicyCount>> {
        return this.paginationService.cursor(this.databaseService.client.role, {
            ...params,
            where: {
                ...where,
                ...type,
            },
            include: RoleWithPolicyCountInclude,
        });
    }
    ```

5. Add a service method that forwards the params and the filter fragment to the repository (`src/modules/role/services/role.service.ts`):

    ```typescript
    async getListCursorBySystem(
        pagination: IPaginationQueryCursorParams,
        type?: Record<string, IPaginationIn>
    ): Promise<IResponsePaginationReturn<IRoleWithPolicyCount>> {
        return this.roleRepository.findWithPaginationCursorBySystem(
            pagination,
            type ?? null
        );
    }
    ```

6. Write the use case. It builds the params with `PaginationQueryUtil`, builds each filter with `PaginationFilterUtil`, merges the state into the request store, and calls the service with the params and the filter's `where` fragment. A cursor route passes its cursor scope as the `scope` option. The `inEnum` call takes the field, the query value, and the allowed values, and it returns `null` for a blank value or `{ where, storeFilter }`. A value outside the allowed values throws `PaginationFilterInvalidValueEnumException`, which answers HTTP status 422 with the status code `50200` (`src/modules/role/use-cases/role.get-list-cursor-by-system.use-case.ts`):

    ```typescript
    const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
        scope: RoleSystemListCursorScope,
        availableSearch: RoleDefaultAvailableSearch,
        orderBy: RoleOrderBy,
        defaultOrderBy: EnumRoleOrderBy.latest,
    });
    const type = this.paginationFilterUtil.inEnum(
        Prisma.RoleScalarFieldEnum.type,
        query.type,
        RoleDefaultType
    );
    this.requestStoreService.merge(PaginationStoreKey, {
        ...storePatch,
        filters: {
            ...storePatch.filters,
            ...(type?.storeFilter ?? {}),
        },
    });

    const { data, ...others } = await this.roleService.getListCursorBySystem(
        params,
        type?.where
    );
    ```

    The `storeFilter` goes to the request store for the response metadata, and the `where` fragment goes down through the service to the repository. The use case then maps each row to `RoleListResponseDto`, replacing `_count` with the policy count, and returns the data together with the pagination fields (`...others`); the use case spec of step 10 asserts that mapping.

7. Register the use case in its `<Module>UseCaseModule`, in `providers` and in `exports`. The router module of the scope imports the use-case module, so the controller can inject the use case (`src/router/http/router.http.system.module.ts` imports `RoleUseCaseModule`). This is the registration in the role use-case module (`src/modules/role/role.use-case.module.ts`):

    ```typescript
    providers: [
        RoleGetListOffsetByAdminUseCase,
        RoleGetListCursorBySystemUseCase,
        // ...
    ],
    exports: [
        RoleGetListOffsetByAdminUseCase,
        RoleGetListCursorBySystemUseCase,
        // ...
    ],
    ```

8. Bind the schema and the page decorator in the controller. `@ResponsePagination` takes the schema of one item, and the method returns the page (`src/modules/role/controllers/role.system.controller.ts`):

    ```typescript
    @Doc({
        summary: 'get list of roles',
        description:
            'orderBy presets: latest (createdAt descending, default), name (name ascending).',
    })
    @ResponsePagination('role.list', { schema: RoleListResponseSchema })
    @ApiKeySystemProtected()
    @Get('/list')
    async list(
        @Query({ schema: RoleSystemListRequestSchema })
        query: RoleSystemListRequestDto
    ): Promise<IResponsePaginationReturn<RoleListResponseDto>> {
        return this.roleGetListCursorBySystemUseCase.execute(query);
    }
    ```

    The guard decorators differ by scope: the stack of each scope and its order are in the [Route Protection Guide][ref-doc-guide-route-protection].

9. Add the message path of the route to the language file ([I18n Guide][ref-doc-guide-i18n]).
10. Write the unit specs. The use case spec sits in `test/unit/modules/<module>/use-cases/<module>.<action>.use-case.spec.ts` and asserts the params the use case passes to the service, the merge into the request store, and the mapping of the rows (`test/unit/modules/role/use-cases/role.get-list-cursor-by-system.use-case.spec.ts`). The service spec sits in `test/unit/modules/<module>/services/`, and the schema spec in `test/unit/modules/<module>/dtos/request/`. This assertion of the use case spec checks the merge into the request store:

    ```typescript
    expect(requestStoreService.merge).toHaveBeenCalledWith(PaginationStoreKey, {
        availableSearch: ['name'],
        availableOrderBy: ['latest', 'name'],
        orderBy: 'latest',
        perPage: 20,
        filters: {},
    });
    ```

### Add an offset list route

For an offset route under `/admin`, follow the ten steps of the cursor route with these changes, each named by the step it edits:

1. Step 2: leave the cursor scope out of the constants file. The presets may sort a mutable field.
2. Step 3: extend `PaginationOffsetQuerySchema` in the list schema. It carries `page`, `perPage`, and `search` and has no `cursor` (`src/modules/role/dtos/request/role.admin-list.request.dto.ts`).
3. Step 4: the repository method takes `IPaginationQueryOffsetParams` and calls `paginationService.offset` (`findWithPaginationOffsetByAdmin` in `src/modules/role/repositories/role.repository.ts`).
4. Step 5: the service method takes `IPaginationQueryOffsetParams` and the filter fragment (`getListOffsetByAdmin` in `src/modules/role/services/role.service.ts`).
5. Step 6: the use case calls `paginationQueryUtil.offset` with the same options minus `scope` (`src/modules/role/use-cases/role.get-list-offset-by-admin.use-case.ts`).
6. Step 8: the admin controller carries the admin guard stack, listed in the [Route Protection Guide][ref-doc-guide-route-protection] (`src/modules/role/controllers/role.admin.controller.ts`).
7. Expect `page`, `totalPage`, `nextPage`, `previousPage`, and `count` in the response metadata. The client never sends a cursor.

## Check the result

1. Run the typecheck and the unit specs of the module:

    ```bash
    pnpm typecheck
    pnpm test <module>
    ```

2. Call the route with only `perPage=1`. The response holds the first page of one row, so a next page exists, and `metadata` reports the pagination `type` (`cursor`), `perPage` as `1`, `orderBy` as the default preset, `availableOrderBy` with every preset, and `availableSearch`. With the Compose dependencies and the application running and the database seeded, this calls the cursor list of roles with the seeded system API key ([Seeded rows][ref-doc-reference-database-api-key]):

    ```bash
    curl -s 'http://localhost:3000/api/v1/system/role/list?perPage=1' \
      -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP'
    ```

    The answer reads like this, with the row and the cursor of your own database. The role use case sets `filters` to an empty object, and a cursor list carries no `count`:

    ```json
    {
        "statusCode": 200,
        "message": "Here are the roles.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "type": "cursor",
            "hasNext": true,
            "hasPrevious": false,
            "nextCursor": "<nextCursor>",
            "perPage": 1,
            "filters": {},
            "orderBy": "latest",
            "availableSearch": ["name"],
            "availableOrderBy": ["latest", "name"]
        },
        "data": [
            {
                "id": "676a0a1b8b3c2a5d4e6f7003",
                "createdAt": "2026-12-23T07:00:00.000Z",
                "createdBy": "6aac171205d6fc2f45c6d616",
                "updatedAt": "2026-12-23T07:00:00.000Z",
                "updatedBy": "6aac171205d6fc2f45c6d616",
                "name": "user",
                "type": "user",
                "policies": 0
            }
        ]
    }
    ```

3. On an offset route, request `page=2` and read `page`, `totalPage`, and `previousPage`. On a cursor route, send `metadata.nextCursor` back as `cursor` and read the next page:

    ```bash
    curl -s 'http://localhost:3000/api/v1/system/role/list?perPage=1&cursor=<nextCursor>' \
      -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP'
    ```

4. For an offset list, log in as the seeded superadmin with `POST /api/v1/public/user/login/credential` ([Seeded rows][ref-doc-reference-database-user]), then call the admin route with the seeded default API key ([Seeded rows][ref-doc-reference-database-api-key]) and the access token:

    ```bash
    curl -s 'http://localhost:3000/api/v1/admin/role/list?page=1&perPage=1' \
      -H 'x-api-key: local_fyFGb7ywyM37TqDY8nuhAmGW5:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP' \
      -H 'Authorization: Bearer <accessToken>'
    ```

5. Send a cursor with a changed `search` or `orderBy`, reusing the cursor of the earlier call:

    ```bash
    curl -s 'http://localhost:3000/api/v1/system/role/list?perPage=1&orderBy=name&cursor=<nextCursor>' \
      -H 'x-api-key: local_UTDH0fuDMAbd1ZVnwnyrQJd8Q:qbp7LmCxYUTHFwKvHnxGW1aTyjSNU6ytN21etK89MaP2Dj2KZP'
    ```

    The route answers HTTP status 422 with `PaginationInvalidCursorPaginationParamsException` (status code `50202`) and this body. The client itself restarts from the first page, with no `cursor`:

    ```json
    {
        "statusCode": 50202,
        "statusCodeKey": "invalidCursorPaginationParams",
        "module": "pagination",
        "message": "These paging options aren't valid. Check them and try again.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        }
    }
    ```

6. Send a `type` outside the allowed values, an `orderBy` that is not a preset, and a key the schema does not name. The `type` value answers 422 with `PaginationFilterInvalidValueEnumException` (status code `50200`). The other two answer 422 with the status code `50300`.

## Related tasks

- [Schema Guide][ref-doc-guide-schema]: write the item schema.
- [API Documentation Guide][ref-doc-guide-api-documentation]: check the list query in the generated document.
- [Pagination Reference][ref-doc-reference-pagination]: look up a limit, a metadata field, or an error.

<!-- REFERENCES -->

[ref-doc-concept-pagination]: ../concepts/pagination.md
[ref-doc-reference-pagination]: ../reference/pagination.md
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-api-documentation]: api-documentation.md
[ref-doc-guide-i18n]: i18n.md
[ref-doc-guide-route-protection]: route-protection.md
[ref-doc-reference-database-user]: ../reference/database.md#user
[ref-doc-concept-database]: ../concepts/database.md
[ref-doc-reference-database-api-key]: ../reference/database.md#apikey
[ref-doc-reference-http-contract]: ../reference/http-contract.md
