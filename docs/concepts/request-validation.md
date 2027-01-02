---
title: Request Validation
description: How the global validation pipe checks every request body, path param, and bound query against a strict zod schema and turns each failed issue into a localized message.
---

# Request Validation

Request validation runs on zod schemas, and a failed check comes back as a 422 error response. Start here when you write a route or need to make sense of a 422.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [The global pipe](#the-global-pipe)
- [Strict schemas](#strict-schemas)
- [Issue to message mapping](#issue-to-message-mapping)

## Related Documents

- [Schema Guide][ref-doc-guide-schema]: how to write the strict request schemas this page describes
- [Request Pipeline][ref-doc-request-pipeline]: where the pipe sits among the other stages of a request
- [Response][ref-doc-response]: the stripping response schema that mirrors the strict request schema
- [Error Handling][ref-doc-error-handling]: the filter that answers the `RequestValidationException` with a 422
- [HTTP Contract Reference][ref-doc-http-contract]: the error envelope whose `errors` array the mapping fills
- [I18n][ref-doc-i18n]: the message files and the language the mapping reads
- [API Documentation][ref-doc-api-documentation]: the OpenAPI document built from the same schemas
- [File Upload][ref-doc-concept-file-upload]: the CSV import whose row errors the import filter maps

## Overview

The diagram shows how the pipe validates a request shape and how a failure becomes a 422 envelope.

```mermaid
flowchart TB
    REQ["Request body, path param, query"] --> PIPE["RequestSchemaValidationPipe"]
    PIPE --> ZOD["zod schema bound on the parameter"]
    ZOD -->|valid| HANDLER["Controller receives the parsed value"]
    ZOD -->|issues| EXC["RequestValidationException"]
    EXC --> FILTER["AppValidationFilter"]
    FILTER --> MSG["MessageService<br/>issue-to-message mapping"]
    MSG --> ERR["422 error envelope"]
```

- Every request shape is a [zod][ref-zod] schema. The schemas reach NestJS through the [Standard Schema][ref-standard-schema] interface, so the pipe validates against whatever schema the parameter binds.
- The same schema produces the OpenAPI document through [zod-openapi][ref-zod-openapi], so the validated contract and the documented contract are one definition.
- A schema both checks and normalizes: trimming and lower-casing run in the schema, so every layer below the controller sees one canonical value.
- Which fields a caller may send on a route is the request schema of that route, and which fields a caller reads is its response schema. Both are declared per route, so a field exists on a route only where its schema names it.

## The global pipe

`RequestSchemaValidationPipe` extends the framework's `StandardSchemaValidationPipe` and is the one `APP_PIPE`, registered in `RequestModule.forRoot()` (`src/common/request/request.module.ts`):

```typescript
{
    provide: APP_PIPE,
    useClass: RequestSchemaValidationPipe,
},
```

The subclass adds two rules to the framework pipe (`src/common/request/pipes/request.schema-validation.pipe.ts`):

- It fails closed on `body` and `param`. An argument of either kind that arrives with no schema throws `RequestSchemaMissingException`, so the handler never receives an unchecked value. A `query` with no schema passes: the handler receives Express's parsed query object as sent, with string or array values and nothing checked. Every route that reads a query binds a schema, and the pipe does not enforce it.
- It stamps an empty issue path with the bound argument name, or with the argument kind when the binding has no name, before it builds the exception. A named parameter such as `@Param('roleId', ...)` reports `errors[].property` as `roleId`. A root issue on a whole body or whole query binding, such as an unknown key, reports `body` or `query`.

The framework pipe strips the keys `__proto__`, `prototype`, and `constructor` from the value, nested objects included, before it validates. The strip is silent, and the keys are gone before a strict object looks at the value, so a request that carries one fails no check for it.

A failed validation throws `RequestValidationException` with the raw `StandardSchemaV1.Issue[]`. The error body carries the application `statusCode` `50300`, and `AppValidationFilter` answers HTTP 422 ([Error Handling][ref-doc-error-handling]).

The body parser also reports a malformed body as a `RequestValidationException` with one `invalid_format` issue on `body`, so a body that does not parse takes the same path.

## Strict schemas

A request schema is the contract of its route, and the kit holds every schema to the same shape.

- A request schema is `z.strictObject` at the root, so an unknown key is a validation error, and a caller learns that a field was not accepted and never assumes it was saved. A nested object is a `z.strictObject` too, as `DeviceRequestSchema` is inside the login request. A map with keys the caller chooses, such as the feature-flag metadata, is a `z.record` that bounds its keys, its values, and its entry count. In a request, keys are dropped without an error in two places: the framework pipe strips the three prototype keys, and `clientExtensionResults` in the two passkey response schemas (`src/modules/mfa/validations/`) is a `z.object({})` that accepts any object and strips every key. A response schema is `z.object`, the lenient mirror that strips a key it does not declare, so a column added to a model never leaks ([Response][ref-doc-response]).
- A field carries its constraints: `.min()`, `.max()`, `.regex()`, or `z.enum()`. A bare `z.string()` is unvalidated wire input, and every string and array has an upper bound. The bound of a list `cursor` sits outside its schema: `PaginationQueryUtil` checks the length and answers a longer cursor with a 422.
- Free text a person types, such as a name, a description, or a message, is trimmed and lower-cased at the boundary with `.trim().toLowerCase()`, so a workspace typed `Acme Team` is stored as `acme team`. A value the application compares or matches without regard to case, such as a username, an email address, or a role name, takes the same two calls. A device name is client-reported and is only trimmed, so a device model keeps its case. A typed mobile number, a phone code, and a one-time code are trimmed. A secret, a token, a device fingerprint, and a slug are taken as sent.
- Every field carries `.meta({ description, example })`, which is the source of the OpenAPI description. A field that holds an object needs no `example`, because its inner fields carry the examples.
- `.optional()` marks a field a caller may leave out, and the request DTO types that field as `undefined` when it is absent.
- An update body is a full replace. Every editable field is required, a nullable field takes `null` to clear it, and a field left out answers 422.
- A check too detailed for a chained method is a zod schema constant in the `validations/` folder of the module that owns the value it checks, with its regex in that module's `<module>.constant.ts`. `src/common/request/validations/` keeps the shapes no other module owns. A validation file exports schema constants only, and custom logic sits inside the chain (`refine`, `superRefine`, `transform`, `preprocess`, or a `pipe` callback).
- The kit's validations sit with their owners: `DatabaseMongoIdSchema` (MongoDB ids), `HelperEncryptionSecretSchema` (encryption secrets), `MessageLanguageSchema` (message languages), `StorageObjectKeySchema` (storage object keys), and `AwsSesIdentityArnSchema` (AWS SES identity ARNs). The request kit holds the boolean string, email, required string, URL, and trusted proxy schemas, and the `RequestOptionalEnv*` wrappers. An owner's optional-env schema pipes `RequestOptionalEnvSchema` into its value schema, as `AwsOptionalEnvSesIdentityArnSchema` does.
- `RequestEmailSchema` walks an address part by part and reports the i18n path of the first rule that fails under `request.error.email.*`, so a client learns which rule broke.

This is the update body of a role, a full replace in a strict root object (`src/modules/role/dtos/request/role.update.request.dto.ts`). Both fields are required, `description` takes `null` to clear it, and each carries `.meta()`:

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

## Issue to message mapping

`MessageService` (`setValidationMessage`) turns each issue into an entry of the `errors` array in the error body (`src/common/message/services/message.service.ts`). An entry has three fields, declared in `src/common/message/interfaces/message.interface.ts`:

```typescript
export interface IMessageValidationError {
    key: string;
    property: string;
    message: string;
}
```

Each field is derived per issue:

1. `key` is the issue `code` in camelCase, so `too_small` becomes `tooSmall`. An issue with no string `code` takes the key `custom`.
2. `property` is the issue `path` joined with dots, so a nested field reads `address.street`. An empty path becomes `Unknown`. The pipe stamps a root issue with the argument name or kind first, so a pipe failure never reaches that fallback.
3. `message` is resolved in two lookups:
    - The issue's own `message` is translated first. When the schema raised a message path such as `request.error.email.invalid`, the translation is the answer.
    - When the translation comes back unchanged, which means the text is no path, the message is looked up under `request.error.{key}`, so a plain zod issue still gets a localized sentence. A custom message written as plain text, not as a path, is therefore discarded and the `request.error.{key}` sentence answers instead.
4. Both lookups fill `{property}` with the last segment of the path.

The language is the request language ([Language resolution][ref-doc-i18n-resolution]). The lookups read the `error` object of `src/languages/en/request.json`. The excerpt marks each skipped run with a `// ...` line:

```jsonc
{
    "error": {
        // ...
        "tooSmall": "{property} is below the minimum allowed.",
        "tooBig": "{property} is above the maximum allowed.",
        "invalidFormat": "{property} isn't in the right format.",
        // ...
        "custom": "{property} isn't valid. Check it and try again.",
        // ...
    },
}
```

The `error` object also holds one entry per remaining zod issue code, the keys of the request exceptions (`validation`, `schemaMissing`, `contextMissing`, `payloadTooLarge`, `unsupportedMediaType`), the named rule keys (`isAfterNow` and the `*OtherProperty` rules), and the nested `email` group.

A file import returns the same entries per row. `AppValidationImportFilter` catches `FileImportException` and calls `setValidationImportMessage`, which maps each row's issues the same way and answers `{ row, errors }` entries ([CSV import][ref-doc-concept-file-upload-csv]).

<!-- REFERENCES -->

[ref-zod]: https://zod.dev
[ref-zod-openapi]: https://github.com/samchungy/zod-openapi
[ref-standard-schema]: https://standardschema.dev
[ref-doc-guide-schema]: ../guides/schema.md
[ref-doc-request-pipeline]: request-pipeline.md
[ref-doc-response]: response.md
[ref-doc-error-handling]: error-handling.md
[ref-doc-http-contract]: ../reference/http-contract.md
[ref-doc-i18n]: i18n.md
[ref-doc-i18n-resolution]: i18n.md#language-resolution
[ref-doc-api-documentation]: api-documentation.md
[ref-doc-concept-file-upload]: file-upload.md
[ref-doc-concept-file-upload-csv]: file-upload.md#csv-import
