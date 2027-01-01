---
title: HTTP Contract Reference
description: The success envelope, the error envelope, the base metadata fields, and the request and response headers of every API response.
---

# HTTP Contract Reference

This page lists the shapes and headers a client sees on every response, for a developer who looks up a field or a header of a response.

## Table of Contents

- [Related Documents](#related-documents)
- [Success envelope](#success-envelope)
- [Error envelope](#error-envelope)
- [Metadata](#metadata)
- [Response headers](#response-headers)
- [Request headers](#request-headers)

## Related Documents

- [Response][ref-doc-response]: the interceptor that turns a handler's return into the success envelope listed here
- [Error Handling][ref-doc-error-handling]: the filters that turn a failure into the error envelope listed here
- [Request Validation][ref-doc-request-validation]: the source of the `errors` entries of a validation failure
- [I18n][ref-doc-i18n]: the language rules that decide `message` and `metadata.language`
- [Pagination Reference][ref-doc-reference-pagination]: the fields a paginated route adds to `metadata`
- [Status Codes Reference][ref-doc-reference-status-codes]: the `statusCode` values the error envelope carries
- [Security][ref-doc-security]: the rate-limit and security headers listed under Response headers

## Success envelope

A route that declares a schema answers `{ statusCode, message, metadata, data }`. A route with no payload omits `data`. The schema is `ResponseSchema` (`src/common/response/dtos/response.dto.ts`).

| Field | Type | Description |
| --- | --- | --- |
| `statusCode` | `number` | The HTTP status by default. A use case overrides this field alone through `metadata.statusCode` on its return, and overrides the HTTP status alone through `metadata.httpStatus`, so a success `statusCode` can differ from the HTTP status. Only the database health route sets either, both to 503 |
| `message` | `string` | The localized message of the route's message path |
| `metadata` | object | [Metadata](#metadata) |
| `data` | route schema | The payload, validated and stripped by the route's response schema. Absent on a route with no payload |

This is the body of the public hello route, whose `HelloResponseSchema` shapes `data` (`src/modules/hello/dtos/response/hello.response.dto.ts`):

```json
{
    "statusCode": 200,
    "message": "Hello! Welcome.",
    "metadata": {
        "language": "en",
        "timestamp": "2022-08-10T14:22:17.231+07:00",
        "timezone": "Asia/Jakarta",
        "version": "1",
        "repoVersion": "1.0.0",
        "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
        "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
    },
    "data": {
        "date": {
            "iso": "2022-08-10T14:22:17.231+07:00"
        },
        "app": {
            "name": "ACK NestJs Boilerplate",
            "env": "development",
            "timezone": "Asia/Jakarta"
        },
        "message": {
            "availableLanguage": ["en"],
            "defaultLanguage": "en"
        }
    }
}
```

- The HTTP status is `201` for a `POST`, `200` otherwise, or the value of `@HttpCode`.
- A paginated route answers `data` as an array and extends `metadata` with the pagination fields, which [Pagination Reference][ref-doc-reference-pagination-metadata] lists.
- A file route answers the file bytes with no envelope, and the metadata headers still apply.

A paginated route answers `ResponsePaginationSchema` (`src/common/response/dtos/response.pagination.dto.ts`). This is the offset body of the admin role list, first page, `perPage` of 1, with the item shaped by `RoleListResponseSchema` (`src/modules/role/dtos/response/role.list.response.dto.ts`):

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
        "type": "offset",
        "count": 2,
        "hasNext": true,
        "hasPrevious": false,
        "totalPage": 2,
        "page": 1,
        "nextPage": 2,
        "perPage": 1,
        "filters": {},
        "orderBy": "latest",
        "availableSearch": ["name"],
        "availableOrderBy": ["latest", "name"]
    },
    "data": [
        {
            "id": "66c8b1f2a4d3e5f607182930",
            "createdAt": "2022-08-10T07:22:17.231Z",
            "createdBy": null,
            "updatedAt": "2022-08-10T07:22:17.231Z",
            "updatedBy": null,
            "name": "admin",
            "type": "admin",
            "policies": 3
        }
    ]
}
```

This is the cursor body of the public country list, `perPage` of 1, with the item shaped by `CountryResponseSchema` (`src/modules/country/dtos/response/country.response.dto.ts`). A cursor body carries `nextCursor` when a next page exists, and no `page`, `totalPage`, `nextPage`, or `previousPage`. It carries `count` only when the read sets `includeCount`, which no list does:

```json
{
    "statusCode": 200,
    "message": "Here are the countries.",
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
        "nextCursor": "aG9wZS1pdC1pcy1hbi1vcGFxdWUtdG9rZW4",
        "perPage": 1,
        "orderBy": "latest",
        "availableSearch": ["name", "alpha2Code", "alpha3Code", "continent"],
        "availableOrderBy": ["latest", "name", "alpha2Code"]
    },
    "data": [
        {
            "id": "66c8b1f2a4d3e5f607182931",
            "createdAt": "2022-08-10T07:22:17.231Z",
            "createdBy": null,
            "updatedAt": "2022-08-10T07:22:17.231Z",
            "updatedBy": null,
            "name": "Indonesia",
            "alpha2Code": "ID",
            "alpha3Code": "IDN",
            "phoneCode": ["62"],
            "continent": "Asia",
            "timezone": "Asia/Jakarta"
        }
    ]
}
```

## Error envelope

Every failure answers `{ statusCode, statusCodeKey, module, message, metadata }`, with the optional fields below. The schema is `ResponseErrorSchema` (`src/common/response/dtos/response.error.dto.ts`).

| Field | Type | Description |
| --- | --- | --- |
| `statusCode` | `number` | The application status code of the exception, or the HTTP status for a framework error. It is not the HTTP status of an application error ([Status Codes Reference][ref-doc-reference-status-codes]) |
| `statusCodeKey` | `string` | The member name of the status-code enum. A framework error carries the camelCase HTTP status name |
| `module` | `string` | The owning module of the exception. A framework error carries `http`, and an unknown error carries `app` |
| `message` | `string` | The localized message of the exception's message path |
| `metadata` | object | [Metadata](#metadata). An exception's own metadata adds keys beneath the standard ones |
| `data` | `unknown` | Optional. `AppHttpFilter` copies it from the `HttpException` response object, and no other filter sets it |
| `errors` | array | Optional. The field errors of a request, or the row errors of an import |

- A validation failure answers `errors` entries of `{ key, property, message }`, with the status code `50300`, the module `request`, and HTTP 422.
- A failed CSV import answers `errors` entries of `{ row, errors }`, where `errors` holds the same three fields per issue. It carries the status code `50104` and the module `file`, with HTTP 422.
- An error never carries the cause of the failure. For an HTTP status of 500 or above, the filters log the cause and report it to Sentry.
- An unknown error answers HTTP 500 with the status code `50000`, the key `unknown`, and the module `app`.
- A rate-limited request answers HTTP 429 from the framework filter, with the `statusCode` `429`, the key `tooManyRequests`, and the module `http`.

This is the body of `RoleNotFoundException`, HTTP 404 (`src/modules/role/exceptions/role.not-found.exception.ts`):

```json
{
    "statusCode": 50500,
    "statusCodeKey": "notFound",
    "module": "role",
    "message": "That role couldn't be found.",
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

This is the validation body of the credential login route sent an empty JSON object, HTTP 422. Each `errors` entry is `MessageValidationErrorSchema` (`src/common/message/dtos/message.validation-error.dto.ts`), and `property` fills the `{property}` of the message:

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
            "key": "invalidType",
            "property": "email",
            "message": "email isn't the right type of value. Check it and try again."
        },
        {
            "key": "invalidType",
            "property": "password",
            "message": "password isn't the right type of value. Check it and try again."
        },
        {
            "key": "invalidValue",
            "property": "from",
            "message": "from isn't one of the allowed options. Choose a different one."
        },
        {
            "key": "invalidType",
            "property": "device",
            "message": "device isn't the right type of value. Check it and try again."
        }
    ]
}
```

This is the body of a failed import, HTTP 422. Each `errors` entry is `MessageValidationImportErrorSchema` (`src/common/message/dtos/message.validation-import-error.dto.ts`): a `row` and the validation entries of that row:

```json
{
    "statusCode": 50104,
    "statusCodeKey": "importInvalid",
    "module": "file",
    "message": "Some rows in your file aren't valid. Fix them and try again.",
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
            "row": 3,
            "errors": [
                {
                    "key": "tooSmall",
                    "property": "name",
                    "message": "name is below the minimum allowed."
                }
            ]
        }
    ]
}
```

## Metadata

The base `metadata` is `ResponseMetadataSchema` (`src/common/response/dtos/response.metadata.dto.ts`), built by `ResponseMetadataService.create()` for a success and for a failure.

| Field | Type | Description |
| --- | --- | --- |
| `language` | `string` | The language the message resolved in. `en` is the one shipped |
| `timestamp` | `string` | The time of the response as ISO 8601 with an offset |
| `timezone` | `string` | The time zone of the application |
| `version` | `string` | The API version of the request URL, or the default version `1` (`app.urlVersioning.defaultVersion`) |
| `repoVersion` | `string` | The application version from `package.json` |
| `requestId` | `string` or `null` | The request id. The request id middleware keeps a valid `x-request-id` and generates a UUID v7 when the header is missing or invalid. `null` only when the request store holds none, which a response built before that middleware ran would show |
| `correlationId` | `string` or `null` | The correlation id, resolved by the same rule from `x-correlation-id`. A missing header gets a new UUID v7 of its own, not the request id. `null` when the request store holds none |

## Response headers

`ResponseMetadataService.setHeaders` writes the metadata headers on every success and every failure.

| Header | Value |
| --- | --- |
| `x-custom-lang` | `metadata.language` |
| `x-timestamp` | `metadata.timestamp` |
| `x-timezone` | `metadata.timezone` |
| `x-version` | `metadata.version` |
| `x-repo-version` | `metadata.repoVersion` |
| `x-request-id` | `metadata.requestId`, omitted when it is `null` |
| `x-correlation-id` | `metadata.correlationId`, omitted when it is `null` |
| `x-response-time` | The handling time in milliseconds, from the response-time middleware |
| `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset` | The default limiter, on every request that passes it |
| `x-ratelimit-limit-route`, `x-ratelimit-remaining-route`, `x-ratelimit-reset-route` | The route limiter, on a route that names a tier |
| `x-ratelimit-limit-user`, `x-ratelimit-remaining-user`, `x-ratelimit-reset-user` | The user limiter, on a route that sets `user: true` |
| `retry-after` | Seconds until a blocked limiter admits the client, on a 429. A 429 carries no `x-ratelimit-*` header of the limiter that blocked it, and keeps the headers of a limiter that already admitted the request |
| `content-disposition` | `attachment` with the filename, on a file download |

- The security headers of every response are listed in [Security][ref-doc-security-headers].
- `request.cors.exposedHeaders` lists the metadata headers, `x-response-time`, `content-disposition`, `retry-after`, and the nine rate-limit headers, so a browser client reads them across origins.

## Request headers

| Header | Meaning |
| --- | --- |
| `x-api-key` | The API key and secret of the calling application, as `key:secret` |
| `authorization` | The bearer token of the logged-in user |
| `x-custom-lang` | The requested language, reduced to its first entry and primary subtag (`en-US,en;q=0.9` is `en`). A value outside the available languages falls back to the default |
| `x-request-id` | An optional request id. A value of at most 128 characters from `A-Z a-z 0-9 . _ -` is kept, and any other value is replaced with a UUID v7 the application generates |
| `x-correlation-id` | An optional correlation id, resolved by the same rule as the request id |
| `x-workspace-id` | The active workspace of a workspace-scoped route |
| `x-anonymous-id` | The anonymous identity that a percentage rollout of a feature flag uses for a caller with no user |
| `sentry-trace` | The trace context that a client tracing with Sentry sends |
| `baggage` | The trace metadata that the same client sends beside `sentry-trace` |

- The CORS allowed list in `request.cors.allowedHeaders` holds every header above, plus `accept`, `accept-language`, `content-language`, `content-type`, `x-requested-with`, and `user-agent`.

<!-- REFERENCES -->

[ref-doc-response]: ../concepts/response.md
[ref-doc-error-handling]: ../concepts/error-handling.md
[ref-doc-request-validation]: ../concepts/request-validation.md
[ref-doc-i18n]: ../concepts/i18n.md
[ref-doc-reference-pagination]: pagination.md
[ref-doc-reference-pagination-metadata]: pagination.md#metadata-fields
[ref-doc-reference-status-codes]: status-codes.md
[ref-doc-security]: ../concepts/security.md
[ref-doc-security-headers]: ../concepts/security.md#headers
