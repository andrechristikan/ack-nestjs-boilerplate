---
title: Pagination Reference
description: The query parameters, limits, metadata fields, service methods, filter helpers, and errors of the offset and cursor list kit.
---

# Pagination Reference

This page lists the facts of the pagination kit in `src/common/pagination/`, for a developer who looks up a query parameter, a limit, a metadata field, or a kit method.

## Table of Contents

- [Related Documents](#related-documents)
- [Query parameters](#query-parameters)
- [Limits](#limits)
- [Metadata fields](#metadata-fields)
- [PaginationModule](#paginationmodule)
- [PaginationService](#paginationservice)
- [PaginationQueryUtil](#paginationqueryutil)
- [PaginationFilterUtil](#paginationfilterutil)
- [PaginationCursorUtil](#paginationcursorutil)
- [PaginationOffsetUtil](#paginationoffsetutil)
- [Enums](#enums)
- [Errors](#errors)

## Related Documents

- [Pagination][ref-doc-concept-pagination]: how the offset, cursor, sealing, and presets behind these parameters and limits work
- [Pagination Guide][ref-doc-guide-pagination]: the steps that call the `PaginationService`, `PaginationQueryUtil`, and `PaginationFilterUtil` methods listed here
- [HTTP Contract Reference][ref-doc-http-contract]: the envelope the metadata fields sit in
- [Status Codes Reference][ref-doc-reference-status-codes]: the status code of each error below
- [Response][ref-doc-response]: the interceptor that builds the page metadata

## Query parameters

The base schemas are `PaginationOffsetQuerySchema` and `PaginationCursorQuerySchema`. A list schema extends one of them and adds its `orderBy` and its filters.

| Parameter | Strategy | Type | Description |
| --- | --- | --- | --- |
| `page` | offset | integer | The 1-based page number. Absent means 1 |
| `cursor` | cursor | string | The `nextCursor` of the previous page. Absent or blank means the first page |
| `perPage` | both | integer | Rows per page. Absent means the route's default, `20` unless the route sets another |
| `search` | both | string | A case-insensitive partial match across the route's search fields. Trimmed, at most 100 characters. A longer value answers HTTP status 422 with the status code `50300`, from the list schema. A list with no search field omits the parameter from its schema |
| `orderBy` | both | string | One preset name of the route, or an empty string. Absent or empty means the route's default preset, the `defaultOrderBy` the use case passes |
| a filter | both | string | A route's own field, bounded by the route's schema: an enum filter takes a comma-separated list of at most 256 characters, a boolean filter takes `true` or `false`, and an id filter takes a MongoDB ObjectId. A value the schema refuses answers HTTP status 422 with the status code `50300` |

## Limits

| Limit | Value | Constant |
| --- | --- | --- |
| Default `perPage` | 20 | `PaginationDefaultPerPage` |
| Maximum `perPage` | 100 | `PaginationDefaultMaxPerPage` |
| Maximum `page` | 20 | `PaginationDefaultMaxPage` |
| Maximum `search` length | 100 characters | `PaginationDefaultMaxSearchLength` |
| Maximum filter length | 256 characters, set on each route's comma-separated enum filter field | `PaginationMaxFilterLength` |
| Maximum cursor length | 2560 characters | `PaginationMaxCursorLength` |
| Cursor characters | `A-Za-z0-9_.-` | `PaginationCursorFormatRegex` |
| Cursor fingerprint | 16 hex characters | `PaginationCursorFingerprintLength` |
| Sort of a read with no preset | `createdAt` descending | `PaginationDefaultOrderBy` |
| Tiebreak field | `id` | `PaginationDefaultCursorField` |
| Filter list separator | `,` | `PaginationFilterValueSeparator` |
| Query fields left out of the fingerprint | `cursor`, `perPage`, and the raw `orderBy` query field (the resolved sort is in it) | `PaginationFingerprintExcludedFields` |
| Cursor encryption purpose | `PaginationCursor` | `PaginationCursorEncryptionPurpose` |
| Cursor encryption context | `PaginationCursorContext` | `PaginationCursorEncryptionContext` |
| Key of a date inside the token | `$date` | `PaginationCursorDateKey` |
| Request store key of the list state | `PaginationStoreKey` | `PaginationStoreKey` |

## Metadata fields

A paginated response adds these fields to the base [metadata][ref-doc-http-contract-metadata]. The schema is `ResponsePaginationMetadataSchema`.

| Field | Strategy | Type | Description |
| --- | --- | --- | --- |
| `type` | both | `offset` or `cursor` | The strategy of the response |
| `perPage` | both | number | Rows per page |
| `count` | offset, or cursor with a count | number | The total of matching rows |
| `hasNext` | both | boolean | Whether a next page exists |
| `hasPrevious` | both | boolean | Whether a previous page exists. Always `false` on a cursor page |
| `page` | offset | number | The current page, 1-based |
| `totalPage` | offset | number | The number of pages, at most 20 |
| `nextPage` | offset | number | Present when `hasNext` is `true` |
| `previousPage` | offset | number | Present when `hasPrevious` is `true` |
| `nextCursor` | cursor | string | Present when `hasNext` is `true` |
| `search` | both | string | The applied search term. Present only when the route has search fields and the term is not blank |
| `filters` | both | object | The applied filters, by field name. Present only when the use case records filters, and empty when none applies |
| `orderBy` | both | string | The name of the preset applied |
| `availableSearch` | both | string array | The search fields of the route. Empty when the route has none |
| `availableOrderBy` | both | string array | The preset names of the route |
| `computedAt` | analytic lists | date | When the stored snapshot behind an analytic list was computed. Absent before the snapshot's first computation and on a list with no snapshot |

- `previousCursor` is declared on the schema and never populated.
- A list that drops rows after the read can answer a short or empty page with `hasNext` `true` ([Offset and cursor][ref-doc-concept-pagination-strategies]).
- `data` is the array of rows, validated against the route's item schema.

## PaginationModule

`PaginationModule.forRoot()` is `@Global()`, so no feature module imports it.

- It exports `PaginationService`, `PaginationQueryUtil`, `PaginationOffsetUtil`, and `PaginationFilterUtil`.
- It provides `PaginationCursorUtil` for `PaginationService` and `PaginationQueryUtil`, the two that call it, and does not export it.

## PaginationService

`PaginationService` (`src/common/pagination/services/pagination.service.ts`) pages at the database. A repository injects it and passes the Prisma delegate of the model it owns.

| Method | Arguments | Returns |
| --- | --- | --- |
| `offset(delegate, args)` | `args` is `IPaginationOffsetArgs`: `limit`, `skip`, `orderBy`, an optional `where`, and an optional `select` or `include`, never both | `IPaginationOffsetReturn`: `type`, `count`, `perPage`, `page`, `totalPage`, `hasNext`, `hasPrevious`, optional `nextPage` and `previousPage`, and `data` |
| `cursor(delegate, args)` | `args` is `IPaginationCursorArgs`: `limit`, `orderBy`, `fingerprint`, an optional `where` and `cursor`, an optional `select` or `include`, never both, and an optional `includeCount` | `IPaginationCursorReturn`: `type`, `perPage`, `hasNext`, an optional `cursor` and `count`, and `data` |

- `offset` runs the count and the page query together. The count ignores `select`, so a narrow projection never changes the total.
- `cursor` reads `limit + 1` rows through a keyset filter and seals the last row into `cursor` when a next page exists.
- Both append `{ id: <direction of the last term> }` to `orderBy` through `PaginationQueryUtil.resolveTiebreak`, unless a term already names `id`. `PaginationService` appends it, and no repository, service, or use case adds a tiebreak term.
- The route's `defaultOrderBy` decides the order of a request with no `orderBy`. `PaginationDefaultOrderBy` applies only to a read that skips `PaginationQueryUtil` and passes an empty `orderBy`.
- `PaginationOffsetUtil.page` builds an offset return from rows and a total in hand. An analytic list that runs an aggregation pipeline builds its offset return this way, outside `PaginationService`, and its sort ends on `_id`, ascending.

## PaginationQueryUtil

`PaginationQueryUtil` (`src/common/pagination/utils/pagination.query.util.ts`) turns a validated list query into the parameters of the repository and the state of the response.

| Method | Options | Returns |
| --- | --- | --- |
| `offset(dto, options)` | `orderBy` (the preset constant), `defaultOrderBy`, optional `availableSearch`, optional `defaultPerPage` | `params` (`limit`, `skip`, `orderBy`, optional `where`) and `storePatch` |
| `cursor(dto, options)` | the options of `offset` plus the required `scope` | `params` (`limit`, `orderBy`, `fingerprint`, optional `cursor` and `where`) and `storePatch` |
| `resolveTiebreak(orderBy, field)` | none | the order with the tiebreak term appended |

- `orderBy` is a constant typed `IPaginationOrderByPresets`: a preset name maps to an array of one-field sort terms. `defaultOrderBy` is one of its names.
- `offset` validates `page` and `perPage`.
- `cursor` validates `perPage` and the cursor. It trims the cursor first, treats a blank result as absent, then runs `PaginationCursorUtil.checkFormat` (length and allowed characters). Decoding the token and comparing its fingerprint happen later, in `PaginationService.cursor`.
- `cursor` builds the `fingerprint` from `scope`, the query less the excluded fields, and the resolved sort, not the raw `orderBy` field.
- `storePatch` holds `perPage`, the preset name as `orderBy`, `availableSearch`, `availableOrderBy`, and, when present, `search`. An offset patch also holds `page`, which is 1 when the request has none. A cursor patch holds `cursor`, the trimmed request cursor of the current page, and omits it on the first page. A search term applies only when `availableSearch` is not empty.
- The use case merges `storePatch` into the request store under `PaginationStoreKey`, adding its filters' `storeFilter` entries as `filters`. `response.pagination.interceptor.ts` reads that entry to build `search`, `filters`, `orderBy`, `availableSearch`, and `availableOrderBy` of the metadata, and a missing entry raises `RequestContextMissingException`.
- The metadata `page` comes from the offset return, and `nextCursor` from the `cursor` that `PaginationService.cursor` seals for the next page, not from the stored `cursor`.

## PaginationFilterUtil

`PaginationFilterUtil` (`src/common/pagination/utils/pagination.filter.util.ts`) builds typed filters. Each method takes the Prisma scalar field and the query value, and returns `{ where, storeFilter }`, or `null` when the value is blank. The method itself throws on a malformed or out-of-enum value. The optional `options` argument takes `customField`, the model field to filter when it differs from the query field.

| Signature | Query value | Where fragment |
| --- | --- | --- |
| `equalBoolean(field, value, options?)` | a boolean, or the string `true` or `false` | equals the boolean |
| `equalString(field, value, options?)` | a string | equals the trimmed string |
| `equalNumber(field, value, options?)` | a number string | equals the number |
| `notEqual(field, value, options?)` | a string. `options` also takes `isBoolean` and `isNumber` | not equal to the value |
| `inEnum(field, value, allowedValues, options?)` | a comma-separated list. `allowedValues` is the array of values the filter accepts | `in` the values |
| `ninEnum(field, value, allowedValues, options?)` | a comma-separated list, checked against `allowedValues` | `notIn` the values |
| `dateBetween(field, value, options?)` | an ISO date string. `options` also takes `type` (`start` or `end`) and `dayOf` | `gte` for `start`, `lte` for `end`, and `equals` with no type |

## PaginationCursorUtil

`PaginationCursorUtil` (`src/common/pagination/utils/pagination.cursor.util.ts`) seals and reads the cursor. `PaginationService` and `PaginationQueryUtil` call it, and no feature module injects it.

| Method | Takes | Returns |
| --- | --- | --- |
| `seal(token)` | the plain token `{ values, fingerprint }` | the sealed token: an AES-256-GCM string |
| `open(cursor)` | the sealed token string | the plain token, or `null` when it does not decrypt or parse. `PaginationService.cursor` turns `null` into `PaginationFailedToDecodeCursorException` |
| `encodeValues(item, orderBy)` | the last row and the sort | the sort values as JSON, or `null` when a sort value is null. `PaginationService.cursor` turns `null` into `PaginationInvalidCursorDataException` |
| `decodeValues(values, orderBy)` | the token values and the sort | the values with dates restored, or `null` when the fields differ from the sort fields. `PaginationService.cursor` turns `null` into `PaginationInvalidCursorDataException` |
| `keyset(orderBy, values)` | the sort and the decoded values | the `OR` filter of the next page |
| `fingerprint(scope, dto, orderBy)` | the cursor scope, the query, and the sort | the first 16 hex characters of the SHA-256 |
| `checkFormat(cursor)` | the trimmed cursor | the exception to throw (`PaginationCursorTooLongException` or `PaginationInvalidCursorFormatException`), or `null`. `PaginationQueryUtil.cursor` throws it |

## PaginationOffsetUtil

`PaginationOffsetUtil` (`src/common/pagination/utils/pagination.offset.util.ts`) does the offset arithmetic.

| Method | Takes | Returns |
| --- | --- | --- |
| `page(items, count, { skip, limit })` | rows, the total, and the window | an `IPaginationOffsetReturn` with `totalPage` capped at 20 |
| `skip(page, perPage)` | both numbers | `(page - 1) * perPage` |
| `parsePage(page)` | a number, a numeric string, or `null` | the page number, or the exception for the caller to throw: `PaginationInvalidPageException`, `PaginationPageExceedsMaximumException`, or `PaginationPageCannotBeLessThanOneException`. `null` reads as 1 |

## Enums

All are in `src/common/pagination/enums/pagination.enum.ts`.

| Enum                                  | Members            |
| ------------------------------------- | ------------------ |
| `EnumPaginationType`                  | `offset`, `cursor` |
| `EnumPaginationOrderDirectionType`    | `asc`, `desc`      |
| `EnumPaginationFilterBoolean`         | `true`, `false`    |
| `EnumPaginationFilterDateBetweenType` | `start`, `end`     |

## Errors

All answer HTTP status 422 and live in the `pagination` block ([Status Codes][ref-doc-reference-status-codes-pagination]).

| Exception | Raised when |
| --- | --- |
| `PaginationInvalidPageException`, `PaginationPageExceedsMaximumException`, `PaginationPageCannotBeLessThanOneException` | `page` is not an integer, is above 20, or is below 1 |
| `PaginationInvalidPerPageException`, `PaginationPerPageExceedsMaximumException`, `PaginationPerPageCannotBeLessThanOneException` | `perPage` is not an integer, is above 100, or is below 1 |
| `PaginationCursorTooLongException`, `PaginationInvalidCursorFormatException` | the cursor is longer than 2560 characters or holds a character outside the allowed set |
| `PaginationFailedToDecodeCursorException` | `PaginationService.cursor` gets `null` from `open`: the token does not decrypt or parse |
| `PaginationInvalidCursorPaginationParamsException` | the fingerprint differs from the one the request recomputed |
| `PaginationInvalidCursorDataException` | the token values do not match the sort fields, or a sort value on the last row is null |
| `PaginationFilterInvalidValueException`, `PaginationFilterInvalidValueEnumException` | `PaginationFilterUtil` gets a filter value that is a malformed boolean, number, or date, or is outside the enum. Both carry the one status code `50200` |

- The list schema validates the `orderBy` preset name, so an unknown preset answers HTTP status 422 with `50300`, the request validation status code.
- The list schema also rejects a `page` or `perPage` that is not an integer with `50300`, before `PaginationQueryUtil` reads it.

<!-- REFERENCES -->

[ref-doc-concept-pagination]: ../concepts/pagination.md
[ref-doc-guide-pagination]: ../guides/pagination.md
[ref-doc-concept-pagination-strategies]: ../concepts/pagination.md#offset-and-cursor
[ref-doc-http-contract]: http-contract.md
[ref-doc-http-contract-metadata]: http-contract.md#metadata
[ref-doc-reference-status-codes]: status-codes.md
[ref-doc-reference-status-codes-pagination]: status-codes.md#pagination
[ref-doc-response]: ../concepts/response.md
