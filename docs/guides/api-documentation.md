---
title: API Documentation Guide
description: Document a route with @Doc, publish the errors a decorator raises, describe a schema field, and read the generated OpenAPI document.
---

# API Documentation Guide

Document your new route or decorator: publish its errors, describe its schema fields, and read the generated OpenAPI document. A route with its zod schemas already bound is the easiest place to begin.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Document a route](#document-a-route)
    - [Publish the errors of a decorator](#publish-the-errors-of-a-decorator)
    - [Describe a schema field](#describe-a-schema-field)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [API Documentation][ref-doc-concept-api-documentation]: how the document is assembled and who documents what
- [Schema Guide][ref-doc-guide-schema]: the zod schemas the document reads
- [Pagination Guide][ref-doc-guide-pagination]: the sort presets a list route names in its description
- [I18n Guide][ref-doc-guide-i18n]: the message paths an error entry names
- [Status Codes Reference][ref-doc-reference-status-codes]: the `statusCode` values the error entries name

## Prerequisites

- A controller method with its response decorator (`@Response`, `@ResponsePagination`, or `@ResponseFile`) and its zod schemas bound ([Schema Guide][ref-doc-guide-schema]).
- A runnable checkout: `pnpm install`, then `pnpm generate`, a `.env` file, and the Compose dependencies up ([Installation][ref-doc-installation]).

## Steps

### Document a route

1. Add `@Doc` at the top of the decorator stack of the method. The summary is a lowercase phrase. A route needs nothing else for its operation, its inbound headers, or the errors every request can raise: `@Doc` emits `DocGlobalErrors` (`src/common/doc/constants/doc.constant.ts`), which holds the 500 of an unknown error and of the kit's own failures, the 408 timeout, the 413 oversized body, the 415 unsupported media type, the 422 validation, the 429 throttle, and the 503 of the cache Redis, the database, AWS, and storage. The top of the create route shows it (`src/modules/role/controllers/role.admin.controller.ts`):

    ```typescript
    @Doc({ summary: 'create a role' })
    @Response('role.create', { schema: RoleSchema })
    ```

2. Keep the decorators of a method in the order of the slot table in [Decorator order][ref-doc-authorization], top to bottom: `@Doc`, the response decorator, `@Header` when the route sets one, the `*Protected` decorators, `@RequestTimeout` when the route sets one, `@HttpCode`, then the HTTP method decorator. NestJS runs the guards from the bottom up, so the guard nearest the method runs first. The list route of `src/modules/role/controllers/role.admin.controller.ts` shows the upper slots:

    ```typescript
    @Doc({
        summary: 'get list of roles',
        description:
            'orderBy presets: latest (createdAt descending, default), name (name ascending).',
    })
    @ResponsePagination('role.list', { schema: RoleListResponseSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.role,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    ```

    The photo presign route of `src/modules/user/controllers/user.shared.controller.ts` shows the lower slots:

    ```typescript
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/profile/photo/presign/generate')
    ```

    A `@Post` whose action creates no row adds `@HttpCode(HttpStatus.OK)` above the method decorator; one that creates the row its path names keeps the default 201.

3. On a list route, add a `description` that names each sort preset with its sort field and direction, and the default one, as the excerpt above does.
4. Add each guard or credential as its own `*Protected` decorator, which publishes the errors of its guard ([Publish the errors of a decorator](#publish-the-errors-of-a-decorator)).
5. Write no `@ApiOperation`, `@ApiResponse`, or separate documentation file.
6. A route's error responses come only from the global list `@Doc` emits and from its decorators. A controller passes no `errors` option to `@Doc` and calls no `DocErrors`. An error only the route's use case throws, such as a not-found or a conflict, is not in the document; its code is listed in the [Status Codes Reference][ref-doc-reference-status-codes].

### Publish the errors of a decorator

1. Each `*Protected` decorator publishes the errors of its guard (`@RequestThrottleProtected` adds none, because its 429 is in `DocGlobalErrors`), and each kit decorator (`@Response*`, `@RequestEnvProtected`) those of its interceptor or guard, through `DocErrors` (`src/common/doc/decorators/doc.decorator.ts`, where `Doc` lives too). Declare an `IDocResponseEntry[]` constant named `<Decorator>DocErrors`: a kit decorator's in `src/common/{doc,response,request}/constants/`, a `*Protected` decorator's in its module's `constants/<module>.constant.ts`. Spread it into `DocErrors` inside the decorator. A decorator whose error set depends on its arguments takes one constant per branch. This is the role decorator (`src/modules/role/decorators/role.decorator.ts`):

    ```typescript
    return applyDecorators(
        UseGuards(RoleGuard),
        SetMetadata(RoleRequiredMetaKey, requiredRoles),
        DocErrors(...RoleProtectedDocErrors)
    );
    ```

2. Declare each entry as `IDocResponseEntry` (`src/common/doc/interfaces/doc.interface.ts`). It holds the required `httpStatus`, `statusCode`, and `messagePath`, and the optional `schema` (the data of the error body) and `baseSchema` (the envelope, `ResponseSchema` by default). Each value is the one the guard's exception carries: `RoleForbiddenException` (`src/modules/role/exceptions/role.forbidden.exception.ts`) carries the HTTP status, status code, and message path of the entry below. The message path is a path every language file holds ([I18n Guide][ref-doc-guide-i18n]). This is the entry of the role guard (`src/modules/role/constants/role.constant.ts`):

    ```typescript
    export const RoleProtectedDocErrors: IDocResponseEntry[] = [
        {
            httpStatus: HttpStatus.FORBIDDEN,
            statusCode: EnumRoleStatusCodeError.forbidden,
            messagePath: 'role.error.forbidden',
        },
        // ...
    ];
    ```

### Describe a schema field

1. Describe each field of a schema with `.meta({ description, example })`. The document builds from the schemas, so a field with no `.meta` shows no description. This is one field of the role response schema (`src/modules/role/dtos/role.dto.ts`):

    ```typescript
    name: z.string().meta({
        description: 'Name of role',
        example: faker.person.jobTitle(),
    }),
    ```

## Check the result

1. Start the application outside production, where `APP_ENV` is not `production`:

    ```bash
    pnpm start:dev
    ```

2. The port in the URLs, 3000, is the `APP_HTTP_PORT` value `.env.example` sets ([Configuration Reference][ref-doc-reference-configuration]). Open the Swagger UI at `http://localhost:3000/docs`, find the route, and check its summary, its description, its parameters, its success response, its error responses, and the descriptions of its fields.
3. Read the error responses under their HTTP status. Entries that share a status show as one response with one example each, named by its status code and message path. An entry repeated with the same three values shows once.
4. Fetch the same document as JSON from `/docs/json`:

    ```bash
    curl http://localhost:3000/docs/json
    ```

5. Read the file the boot wrote, `generated/swagger.json`. Each start outside production rewrites it, so a tool that needs the document boots the application once and reads the file.

With `APP_ENV` set to `production`, Swagger and `/docs/json` are not served and the boot writes no `generated/swagger.json`, while a file from an earlier boot stays.

## Related tasks

- [Schema Guide][ref-doc-guide-schema]: write the schemas the document reads.
- [Status Code Guide][ref-doc-guide-status-code]: add a code for an error you publish.
- [Pagination Guide][ref-doc-guide-pagination]: name the presets of a list route.

<!-- REFERENCES -->

[ref-doc-concept-api-documentation]: ../concepts/api-documentation.md
[ref-doc-guide-schema]: schema.md
[ref-doc-guide-pagination]: pagination.md
[ref-doc-guide-i18n]: i18n.md
[ref-doc-guide-status-code]: status-code.md
[ref-doc-reference-status-codes]: ../reference/status-codes.md
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-installation]: ../getting-started/installation.md
[ref-doc-authorization]: ../reference/decorators-and-guards.md#decorator-order
