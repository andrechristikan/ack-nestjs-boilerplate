---
title: Logging Reference
description: The log levels, output targets, fields of a log record, redacted keys, and access-log exclusions.
---

# Logging Reference

This page lists the facts of the log output, for a developer who looks up a log field, a redacted key, or an access-log exclusion.

## Table of Contents

- [Related Documents](#related-documents)
- [Levels](#levels)
- [Output targets](#output-targets)
- [Log record fields](#log-record-fields)
- [Request and response fields](#request-and-response-fields)
- [URL redaction](#url-redaction)
- [Redacted keys](#redacted-keys)
- [Redaction limits](#redaction-limits)
- [Access-log exclusions](#access-log-exclusions)

## Related Documents

- [Logging][ref-doc-concept-logging]: how the logger produces the records, request log, and redaction listed here
- [Sentry][ref-doc-concept-sentry]: the event scrub that reads the Redacted keys list and the client-IP keys
- [Middleware Reference][ref-doc-reference-middleware]: the request id and Pino HTTP middleware that fill `requestId` and the access-log line
- [Configuration Reference][ref-doc-reference-configuration-logger]: the `logger` keys behind the switches and filters named here

## Levels

`LOGGER_LEVEL` (`logger.level`) takes one of the six levels of `EnumLoggerLevel`. The `severity` column is the name `LoggerUtil.mapLevelToSeverity` gives a Pino level number: 60 and above is `CRITICAL`, 50 and above `ERROR`, 40 and above `WARNING`, 30 and above `INFO`, 20 and above `DEBUG`, and anything lower `TRACE`.

| Level | Pino number | `severity` in the record | Meaning |
| --- | --- | --- | --- |
| `fatal` | 60 | `CRITICAL` | The process cannot continue |
| `error` | 50 | `ERROR` | Someone must look |
| `warn` | 40 | `WARNING` | Degraded but handled |
| `info` | 30 | `INFO` | A lifecycle fact |
| `debug` | 20 | `DEBUG` | Detail, written at `debug` and `trace` |
| `trace` | 10 | `TRACE` | Detail, written at `trace` only |
| `silent` | above every level | none | `LOGGER_ENABLED` is off: Pino drops every line. It is a Pino level and not a member of `EnumLoggerLevel` |

## Output targets

| Target | Switch | Level filter | Behavior |
| --- | --- | --- | --- |
| Pretty console | `logger.prettyEnabled` (`LOGGER_PRETTY_ENABLED`) | records at or above `logger.level` | `pino-pretty` with colors, the level first, the time as `SYS:standard`, and the message as `[{context}] {msg}` |
| Rolling file | `logger.fileEnabled` (`LOGGER_FILE_ENABLED`) | records at or above `logger.level` | `pino-roll` writes `api.<n>.log`, numbered from 1, under `logger.filePath` (`/logs`, relative to the working directory of the process, so `./logs/api.1.log` first), starts a new number daily or at 10 MB, and creates the folder |
| Standard output | neither switch is on | Pino's own level, `logger.level` | One JSON record per line |

## Log record fields

A record is one JSON object with these fields:

| Field | Type | Holds |
| --- | --- | --- |
| `level` | number | The Pino level number, as the Levels table shows |
| `severity` | string | The Pino level number mapped to a severity name, as the Levels table shows |
| `context` | string | The class that logged, or `LoggerAutoContext` when none is set |
| `requestId` | string or `null` | The request id from the request store |
| `correlationId` | string or `null` | The correlation id from the request store |
| `userId` | string or `null` | The acting user from the request store |
| `timestamp` | number | The time in epoch milliseconds |
| `msg` | string | The message. A `msg` or `message` value of the logged object is cleaned of ANSI sequences, `~`, `→`, numbers at the start of a line (`^\s*\d+\s+` on each line), and extra whitespace. A message passed as a string argument, as the NestJS `Logger` passes it, is written as passed |
| `service` | object | `name` (`app.name`), `environment` (`app.env`), and `version` (`app.version`) |
| `additionalData` | object | The extra data of the call, redacted by `LoggerUtil.redactValue`. Present only when the call passed some |
| `debug` | object | Outside production: `memory.rss` and `memory.heapUsed` in MB, `uptime` in seconds, `pid`, and `hostname` |
| `err` | object or other value | A serialized `Error`: `type` (the error's `name`), `message`, `httpStatus` (the HTTP status), `statusCode` (an `AppBaseException`'s five-digit code), `errorCode` (a foreign error's own `code`), `stack`, and `cause`, each level leaving out a field the error does not carry. The redacted keys do not apply to a serialized error, except to a `cause` that is not an `Error`. Any other value under `err`, such as a provider's error text or object, goes through `LoggerUtil.redactValue`: an object is redacted by key, and a string stays as written |
| `res` | object | The response, on the access-log line |
| `req` | object | The request, on every line logged during an HTTP request, the access-log line included |
| `route` | string | The matched route template, or the unmatched path, on the access-log line ([URL redaction](#url-redaction)) |
| `url` | string | The request URL after redaction, on the access-log line |

## Request and response fields

`req`, on every line logged during an HTTP request:

| Field | Holds |
| --- | --- |
| `method` | The HTTP method |
| `userAgent` | The `user-agent` header |
| `contentType` | The `content-type` header |
| `referer` | The `referer` header as a URL with its sensitive query values replaced by `[REDACTED]` and its fragment dropped, or `null` ([URL redaction](#url-redaction)). The key `referer` redacts the `referer` header inside `headers`, and this top-level field keeps the redacted URL |
| `ip` | `request.ip`, else the socket address, else `unknown` |
| `headers` | The headers, redacted |

`res`, on the access-log line:

| Field | Holds |
| --- | --- |
| `httpCode` | The HTTP status |
| `contentLength` | The `content-length` header |
| `responseTime` | The `x-response-time` header, in milliseconds with the `ms` suffix |
| `headers` | The response headers, redacted |

## URL redaction

`LoggerUrlUtil.redactUrl(url, template)` redacts a URL by the route template of the request. The access-log line, the Sentry scrubbers, and the `referer` field share it. The query and fragment rows apply with or without a template.

| Part | Result |
| --- | --- |
| Path segment whose template segment is `:name` with `name` in `LoggerSensitiveFields` (case-insensitive) | `[REDACTED]` |
| Any other path segment | kept |
| Path with no template (`null`), or with a segment count that differs from the template | every segment kept |
| Query pair with an `=` whose key has a sensitive segment, such as `user[password]` | the key kept, the value `[REDACTED]` |
| Any other query pair, including a pair with no `=` | kept, in order |
| Fragment | dropped |
| Origin of an absolute URL (`scheme://host`) | kept |

The segment counts of the path and the template are compared after one trailing slash is removed from each, and the slash is put back on the output. A query key is URL-decoded, then split at `[`, `]`, and `.`, and each segment is compared case-insensitively, so `user%5Bpassword%5D` matches.

The template is the route Express matched, `request.baseUrl` plus `request.route.path`. A request that matched no route, or only the NestJS wildcard not-found handler (a route path holding `*`), has no template.

`LoggerUrlUtil.redactQuery(query)` applies the query rule to a query string alone, and `extractPath(url)` returns the URL up to its first `?` or `#`.

The access-log line of a request carries two top-level fields, written once the response finishes so the router has matched:

| Field | Holds |
| --- | --- |
| `route` | The matched route template, or the unmatched path (the original URL without query or fragment, unredacted) |
| `url` | `redactUrl` of the original URL with the template |

The `req` object holds neither field, and no `query` or `params`.

In Sentry each item takes its template from its own data: `http.route` in span attributes, in `contexts.trace.data`, or in breadcrumb data, and the method-prefixed `transaction` name of an event (`GET /api/...`, read when the target starts with `/`, `http://`, or `https://`) for `request.url`. A URL with no template keeps every segment. These cases have none:

- most breadcrumbs and every outgoing call
- a `referer` header
- an unmatched path
- an event with no `transaction`, or one that is not a `METHOD /path` name

The scrubbers apply `redactUrl` to `request.url` and to these keys: `url`, `to`, `from`, `url.full`, `url.path`, `http.url`, `http.target`, and `http.request.header.referer` (`LoggerSentryUrlKeys`). They apply `redactQuery` to `url.query`, `http.query`, and `request.query_string`, delete `url.fragment` and `http.fragment`, and redact the body at `http.request.body.data` (`LoggerSentryBodyKeys`). A header attribute (`http.request.header.<name>` and the other `LoggerSentryHeaderKeyPrefixes`) is redacted when its header name is in `LoggerSensitiveFields` or in `LoggerSentryClientIpFields` ([Redacted keys](#redacted-keys)). A transaction or span name is redacted with no template, so its path stays as written ([Sentry][ref-doc-concept-sentry-scrubbing]).

## Redacted keys

`LoggerSensitiveFields` (`src/common/logger/constants/logger.constant.ts`) lists 46 keys, matched case-insensitively. The marker is `[REDACTED]`.

`accessToken`, `apiKey`, `authorization`, `backupCode`, `backupCodes`, `bearer`, `challengeToken`, `code`, `codeVerifier`, `cookie`, `cookies`, `coordinates`, `credential`, `encryptedInviteAcceptLink`, `encryptedJoinRequestReviewLink`, `encryptedLink`, `encryptedPassword`, `gps`, `inviteToken`, `jwt`, `latitude`, `link`, `location`, `longitude`, `newPassword`, `nonce`, `oldPassword`, `otp`, `otpauthUrl`, `passkeyChallengeToken`, `password`, `pendingSecret`, `privateKey`, `recoveryCode`, `referer`, `refreshToken`, `secret`, `secretKey`, `sessionId`, `set-cookie`, `token`, `X-Amz-Credential`, `X-Amz-Security-Token`, `X-Amz-Signature`, `x-anonymous-id`, and `x-api-key`. The three `X-Amz-*` keys are the query parameters of a presigned storage URL, so the query rule of URL redaction replaces their values.

Pino's `redact` option takes each key under these container paths. A key with a dash is addressed as `container["key"]`.

| Container | Paths |
| --- | --- |
| `req` | `req.body`, `req.headers`, `req.query`, `req.params` |
| `res` | `res.body`, `res.headers` |
| `request` | `request.body`, `request.headers`, `request.query`, `request.params` |
| `response` | `response.body`, `response.headers` |

The record has `req` and `res`, with no body, query, or params, so the `body`, `query`, `params`, `request`, and `response` paths match no field of the tables above.

The Sentry scrubbers also match the 13 keys of `LoggerSentryClientIpFields`, case-insensitively: `ip` (the field the request log writes), `x-client-ip`, `x-forwarded-for`, `fly-client-ip`, `cf-connecting-ip`, `fastly-client-ip`, `true-client-ip`, `x-real-ip`, `x-cluster-client-ip`, `x-forwarded`, `forwarded-for`, `forwarded`, and `x-vercel-forwarded-for`. The logger does not read this list, so the application's own log keeps the client IP.

| Sentry data | Client-IP keys |
| --- | --- |
| Log attributes, `extra`, contexts, and a JSON body | redacted at any depth |
| Request headers of an event, and a header attribute | redacted |
| Query string and form body | not matched |
| Span attribute or breadcrumb field that is no header attribute | not matched |

## Redaction limits

Depth counts from the value handed to `LoggerUtil.redactValue`, which is depth 0.

| Limit | Value | Applies to |
| --- | --- | --- |
| `logger.redactMaxDepth` | 5 | `LoggerUtil.redactValue`: an object or array at depth 5 is replaced whole with `[REDACTED]` |
| `logger.redactMaxArrayLength` | 10 | `LoggerUtil.redactValue`: an array is cut after 10 items, and one final item `{ truncated: '...[TRUNCATED] - total length <n>' }` holds the total length |
| `LoggerSentryRedactMaxDepth` | 10 | The Sentry scrub of `extra`, contexts, log attributes, and bodies |
| Buffer | `{ buffer: '[BUFFER]' }` | `LoggerUtil.redactValue` |
| Error cause depth | 5 | `LoggerUtil.serializeError`, counted by its own counter from the error: a cause past depth 5 is left out of `cause` |

## Access-log exclusions

`logger.excludedRoutes` skips the paths below on the access-log line when `logger.accessLogEnabled` is on. The same list excludes events and traces from Sentry, whatever `logger.accessLogEnabled` holds.

- `/api/public/hello` and `/api/public/hello/*`
- `/api/system/health` and `/api/system/health/*`
- `/metrics` and `/metrics/*`
- `/favicon.ico`
- the Swagger prefix (`/docs`) and `/docs/*`
- `/`

The list follows the global prefix (`app.globalPrefix`, `/api`) and the Swagger prefix (`doc.prefix`). The hello and health routes are version neutral, so no pattern holds a version segment.

`LoggerUrlUtil.matchesPatterns` matches the path of the URL, without the query string and the fragment, in lower case:

| Pattern | Matches |
| --- | --- |
| no `*` | the path equal to the pattern |
| `*` alone | every path |
| ends in `*` | the path equal to the text before the `*`, or that starts with that text followed by `/`; when the text ends in `/`, the path that starts with it |
| an inner `*` | the path that starts with the text before the first `*`, ends with the text after the last `*`, and holds the text between them in order |

<!-- REFERENCES -->

[ref-doc-concept-logging]: ../concepts/logging.md
[ref-doc-concept-sentry]: ../concepts/sentry.md
[ref-doc-concept-sentry-scrubbing]: ../concepts/sentry.md#scrubbing
[ref-doc-reference-middleware]: middleware.md
[ref-doc-reference-configuration-logger]: configuration.md#logger
