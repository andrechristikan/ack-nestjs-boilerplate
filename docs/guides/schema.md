---
title: Schema Guide
description: Write the zod request and response schemas of a route, bind them on the controller, and check that the route validates and strips as declared.
---

# Schema Guide

Give a new route its request and response schemas, and bind them on the controller. It helps to know what the route accepts and what it returns before you begin.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Request Validation][ref-doc-concept-request-validation]: how the pipe checks a schema and maps its issues
- [Response][ref-doc-concept-response]: how the interceptor validates and strips the payload
- [HTTP Contract Reference][ref-doc-reference-http-contract]: the envelope the route answers
- [Pagination Guide][ref-doc-guide-pagination]: the list query schema that step 9 points to
- [I18n Guide][ref-doc-guide-i18n]: the message path of the Prerequisites

## Prerequisites

- A feature module with a controller and a use case for the route.
- The shape of the payload the route accepts and the shape it returns.
- A message path for the success message, with its key added to the module's language file ([I18n Guide][ref-doc-guide-i18n]).

## Steps

1. Create the request schema in `src/modules/<module>/dtos/request/<module>.<action>.request.dto.ts`. One file holds one schema constant and the type inferred from it. The root is `z.strictObject`, every field has its constraints and a `.meta`, and free text a person types is trimmed and lower-cased. This is the claim-username request (`src/modules/user/dtos/request/user.claim-username.request.dto.ts`), with its imports:

    ```typescript
    import { UserUsernameRegex } from '@modules/user/constants/user.constant';
    import { z } from 'zod';

    /** @public */
    export const UserClaimUsernameRequestSchema = z.strictObject({
        username: z
            .string()
            .trim()
            .toLowerCase()
            .min(3)
            .max(50)
            .regex(UserUsernameRegex)
            .meta({
                description: 'username to claim',
                example: 'john_doe123',
            })
            .transform(value => value as Lowercase<string>),
    });

    /** @public */
    export type UserClaimUsernameRequestDto = z.infer<
        typeof UserClaimUsernameRequestSchema
    >;
    ```

2. Build a related schema from an existing one with `.extend()`, `.omit()`, `.pick()`, or `.partial()`, and never copy fields. The create request of a role extends its update request (`src/modules/role/dtos/request/role.create.request.dto.ts`):

    ```typescript
    export const RoleCreateRequestSchema = RoleUpdateRequestSchema.extend({
        description: z.string().trim().toLowerCase().max(500).optional().meta({
            description: 'Description of role',
            example: faker.lorem.sentence().toLowerCase(),
        }),
        // ...
    });
    ```

3. Make an update request a full replace. Every editable field is required, and a field that may be empty is `.nullable()` so that `null` clears it. Do not build an update schema with `.partial()` (`src/modules/role/dtos/request/role.update.request.dto.ts`):

    ```typescript
    export const RoleUpdateRequestSchema = z.strictObject({
        description: z.string().trim().toLowerCase().max(500).nullable().meta({
            description: 'Description of role; null clears it',
            example: faker.lorem.sentence().toLowerCase(),
        }),
        type: z.enum([EnumRoleType.admin, EnumRoleType.user]).meta({
            description: 'Representative for role type',
            example: EnumRoleType.admin,
        }),
    });
    ```

4. For a check too detailed for a chained method, such as an email or an id, import a validation from the `validations/` folder of the module that owns the value it checks, such as `DatabaseMongoIdSchema` for an id, or from `src/common/request/validations/` for a shape no other module owns, such as an email. A new validation goes in the owner's `validations/` folder, with its regex in that module's `<module>.constant.ts`. A validation file exports schema constants only. This is the database kit's id validation (`src/common/database/validations/database.mongo-id.validation.ts`), whose regex is `DatabaseMongoIdRegex` in the kit's `database.constant.ts`:

    ```typescript
    import { DatabaseMongoIdRegex } from '@common/database/constants/database.constant';
    import { faker } from '@faker-js/faker';
    import { z } from 'zod';

    /** @public */
    export const DatabaseMongoIdSchema = z
        .string()
        .length(24)
        .regex(DatabaseMongoIdRegex)
        .meta({
            description: 'MongoDB ObjectId',
            example: faker.database.mongodbObjectId(),
        });
    ```

5. Create the response schema in `src/modules/<module>/dtos/<module>.dto.ts` for a shape that other schemas build from or both directions share, or in `src/modules/<module>/dtos/response/<module>.<noun>.response.dto.ts` for one only the response uses. Compose it from a base, and declare only the fields the audience of the route may read. A field left out never leaves the API. This is the role schema, the one step 7 binds (`src/modules/role/dtos/role.dto.ts`):

    ```typescript
    export const RoleSchema = DatabaseResponseSchema.omit({
        deletedAt: true,
        deletedBy: true,
    }).extend({
        name: z.string().meta({
            description: 'Name of role',
            example: faker.person.jobTitle(),
        }),
        // ...
    });

    /** @public */
    export type RoleDto = z.infer<typeof RoleSchema>;
    ```

6. Import the binding pieces into the controller. The parameter decorators are the framework's own, and their `schema` option binds a zod schema to the parameter. This is how `src/modules/role/controllers/role.admin.controller.ts` imports them:

    ```typescript
    import { Doc } from '@common/doc/decorators/doc.decorator';
    import {
        Body,
        Controller,
        Delete,
        Get,
        Param,
        Post,
        Put,
        Query,
    } from '@nestjs/common';
    // ...
    import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
    import {
        Response,
        ResponsePagination,
    } from '@common/response/decorators/response.decorator';
    ```

    `DatabaseMongoIdSchema` is the database kit's schema for a 24-character hex id.

7. Bind the schemas in the controller. The body and each path param take a `{ schema }`, and the success decorator takes the response schema and the message path. This is the create route of a role (`src/modules/role/controllers/role.admin.controller.ts`), with its guard decorators as they stand:

    ```typescript
    @Doc({ summary: 'create a role' })
    @Response('role.create', { schema: RoleSchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.role,
        action: [EnumPolicyAction.read, EnumPolicyAction.create],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/create')
    async create(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Body({ schema: RoleCreateRequestSchema })
        body: RoleCreateRequestDto
    ): Promise<IResponseReturn<RoleDto>> {
        return this.roleCreateByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            body
        );
    }
    ```

8. Bind a path param to a named schema with `@Param('roleId', { schema: DatabaseMongoIdSchema })`. A route with no payload takes `@Response('<message path>')` with no schema and returns `Promise<IResponseReturn<void>>`, as the delete route of the same controller does.
9. Bind a query the same way, with `@Query({ schema })`: the pipe validates it with the strict rule of a body. A query that is not a list is a strict object of its own fields. This is the export route of the user admin controller, whose schema picks three fields of the list schema (`src/modules/user/controllers/user.admin.controller.ts`):

    ```typescript
    @Query({ schema: UserExportRequestSchema })
    query: UserExportRequestDto
    ```

    A list query extends the pagination base schemas and carries `orderBy` and its filters: [Pagination Guide][ref-doc-guide-pagination]. A query with no bound schema reaches the handler unchecked, so bind one on every query a route reads.

10. Return the payload from the use case inside `IResponseReturn`, as `{ data }`. A payload returned outside it reaches the envelope as no `data`. This is the create use case of a role, which hands the created row back (`src/modules/role/use-cases/role.create-by-admin.use-case.ts`):

    ```typescript
    const roleId = this.databaseUtil.createId();
    const created = await this.databaseService.withTransaction(async tx => {
        const role = await this.roleService.createByAdminInTx(tx, roleId, {
            name: body.name,
            description: body.description ?? null,
            type: body.type,
        });

        // ...

        return role;
    });

    return { data: created };
    ```

11. Add a unit spec for each request schema in `test/unit/modules/<module>/dtos/request/<module>.<action>.request.dto.spec.ts`. It parses a valid payload and asserts that exactly the declared fields survive, then parses each invalid case and asserts the issue `path` and `code`. The spec of a response schema mirrors its source path under `test/unit/modules/<module>/dtos/` and asserts that an undeclared key is stripped. Both kinds also assert the `.meta()` of each field. These are the first valid case and the first invalid case of `test/unit/modules/role/dtos/request/role.update.request.dto.spec.ts`:

    ```typescript
    describe('RoleUpdateRequestSchema', () => {
        it('parses description and type into exactly the declared fields', () => {
            const result = RoleUpdateRequestSchema.parse({
                description: 'team lead role',
                type: EnumRoleType.admin,
            });

            expect(result).toEqual({
                description: 'team lead role',
                type: EnumRoleType.admin,
            });
        });

        // ...

        it('rejects a body missing the description', () => {
            const result = RoleUpdateRequestSchema.safeParse({
                type: EnumRoleType.user,
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['description'],
                    code: 'invalid_type',
                }),
            ]);
        });
    ```

## Check the result

1. Run the typecheck and the unit specs of the module:

    ```bash
    pnpm typecheck
    pnpm test <module>
    ```

2. Start the application with `pnpm start:dev`, open the Swagger UI at `/docs`, and read the route. Every field of both schemas shows its description and example, and the `data` of the success response lists only the response fields.
3. Send a body with an extra key. The route answers HTTP 422. The unknown key is one entry with the key `unrecognizedKeys` and the property `body`, because a root issue on a whole-body binding takes the argument kind as its property ([Request Validation][ref-doc-concept-request-validation]):

    ```json
    {
        "statusCode": 50300,
        "statusCodeKey": "validation",
        "module": "request",
        "message": "Some of the information you entered isn't valid. Check it and try again.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "errors": [
            {
                "key": "unrecognizedKeys",
                "property": "body",
                "message": "Some of the information you sent isn't allowed. Remove it and try again."
            }
        ]
    }
    ```

4. Send a path param that is a 24-character string with a non-hex character, such as `zzzzzzzzzzzzzzzzzzzzzzzz`. The route answers 422 with the same envelope, and the `errors` entry names the parameter in `property`, here `roleId`:

    ```json
    {
        "statusCode": 50300,
        "statusCodeKey": "validation",
        "module": "request",
        "message": "Some of the information you entered isn't valid. Check it and try again.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "errors": [
            {
                "key": "invalidFormat",
                "property": "roleId",
                "message": "roleId isn't in the right format."
            }
        ]
    }
    ```

## Related tasks

- [I18n Guide][ref-doc-guide-i18n]: add the message path the route declares.
- [Status Code Guide][ref-doc-guide-status-code]: add the exception a use case throws.
- [API Documentation Guide][ref-doc-guide-api-documentation]: add the summary and read the generated document.
- [Pagination Guide][ref-doc-guide-pagination]: write a list query schema.

<!-- REFERENCES -->

[ref-doc-concept-request-validation]: ../concepts/request-validation.md
[ref-doc-concept-response]: ../concepts/response.md
[ref-doc-reference-http-contract]: ../reference/http-contract.md
[ref-doc-guide-pagination]: pagination.md
[ref-doc-guide-i18n]: i18n.md
[ref-doc-guide-status-code]: status-code.md
[ref-doc-guide-api-documentation]: api-documentation.md
