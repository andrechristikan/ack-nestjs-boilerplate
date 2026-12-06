# HTTP decisions

## Routes and responses

### A request with a body is never `DELETE`

Rule: `http.md`, Route path shape.

- The proof in a `DELETE` body: RFC 9110 gives it no semantics, and an intermediary may drop it.

### A guard-loaded id is read raw and answers not-found

Rule: `guards.md`, Guards.

- The guard validates and answers 422: the workspace header takes the same raw path and would still answer 404 beside it, and the doc kit has no entry for a param.

### Response metadata is typed by its schema, and an exception adds keys through its `metadata` option

Rule: `filter.md`.

- A record of `unknown` values on the metadata type: a nested object type-checks as metadata, where the client reads flat primitive values.
- `Partial<ResponseMetadataDto>`: the filter overwrites every schema key, so the option could add nothing of its own.
- No `metadata` option on the exception: the owner keeps response metadata as part of the template, and an error answering with extra keys needs the option.

### Contact values are censored outside the admin scope, whole to a membership's managers, in the use case

Rule: `security.md`, Contact values; `dto.md`, Shape.

- A censor transform in the response schema: `UserProfileResponseSchema` and the mobile-number schema embedded in it serve an admin route too.
- Censoring the admin scope too: an admin needs the full value to support a user.
- The full value on the user's own profile: a leaked response or a glance at the screen would still give it away.
- Censoring member and invite emails for the membership's managers: they invite and manage members by address, and an invite address echoed back censored to the admin who typed it protects nothing.
- A general "whoever manages a membership" wording: a reader has to work out which roles manage.

### `PaginationQueryUtil` returns the search `where` with no type argument

Rule: `pagination.md`.

- A caller-chosen `TArgsWhere`: the util builds only the search `OR`, so the argument named a type it never produced and needed a cast.

### A refused request is logged by status in the filters

Rule: `filter.md`.

- Requiring `LOGGER_ACCESS_LOG_ENABLED` in production: the access log records every request, the refused ones lost among them.
- Logging every 4xx: a mistyped route and every business error drown the refusals.

### A regex holds characters, a whole-value length is `.min()`, `.max()`, or `.length()`

Rule: `code-style.md`, Literal strings.

- A length quantifier inside the regex (`{32,128}`): a too-short or too-long value answers a format error instead of a length error, the OpenAPI document loses `minLength` and `maxLength`, and a reader no longer finds every length bound in one shape outside the regex, schema and plain code alike.

### A syntax character, a protocol, and a port stay literal at any number of sites

Rule: `code-style.md`, Literal strings.

- A constant per delimiter, protocol, or port written twice (`DatabaseUrlQueryStart = '?'`, `RequestHttpsProtocol = 'https:'`): the name says nothing the value does not, and a per-file count makes one character a constant in one file and a literal in the next.

### Two constants or more of one kind are one enum

Rule: `code-style.md`, Literal strings.

- Sibling constants (`RequestJsonMediaType`, `RequestOctetStreamMediaType`): nothing ties the family together, and a signature cannot take one of them by type.
- A media type kept literal as a standard's value: `application/json` is read across modules, and a typo compiles.

### Route decorator values, config values, and field paths stay literal

Rule: `code-style.md`, Literal strings.

- A constant per route path, param name, and version: each belongs to its own route and is read in one place, and Nest matches a param name to its path token inside the decorator.
- A constant for a `src/configs/` value: the config key already names it, and a constant would split one setting across two files.
- A constant per analytic pipeline field path or zod issue `path` field name: the model or the schema is the field's source, and a constant would mirror it.

### A non-contract literal read at one site, or typed by a library, stays literal

Rule: `code-style.md`, Literal strings.

- A constant for every literal the code compares, switches on, matches, or sends out: at one site the name says nothing the value and its line do not (`'443'`, `'https:'`), and the constants file fills with one-use names.
- A constant for a value a library's type checks (`'fulfilled'`, `'ready'`): the compiler refuses a misspelling, so the name protects nothing.
- A lint refusal of a compared, switched-on, or matched literal: lint counts no sites and reads no library type, so it forces the one-use constants above.

### A DTO is a zod schema and its inferred type

Rule: `dto.md`.

- DTO classes with class-validator, class-transformer, and `@nestjs/swagger` property decorators: the runtime check, the static type, the response strip, and the OpenAPI shape would be parallel declarations that drift, where one schema yields all four.

### A route is an action path under a scope prefix

Rule: `http.md`, Route path shape.

- REST resource routes with the scope decided by guards (`PATCH /users/:id`): an action segment keeps several writes on one resource apart, and a scope prefix lets one router module mount one guard family.

### An update is a full replace

Rule: `null-safety.md`, Update and create.

- PATCH semantics (optional fields, an omitted field left unchanged): a partial update needs a third "unchanged" state beside a value and `null`, the omit-or-null ambiguity the null rules remove.

### A service throws a typed exception class with a module status code

Rule: `exceptions.md`, Who throws.

- Nest's built-in `HttpException` family with a message string: it carries an HTTP status and a string only, where a class per failure gives a client a stable `module` and `statusCode` pair and one i18n path.

### Admin lists are offset, every other list is cursor with no count

Rule: `pagination.md`.

- Offset everywhere: a user-facing list would pay for a count and a deep skip.
- Cursor everywhere: a back-office table needs page jumps and totals, over sets small enough to count.

### Offset pagination caps its metadata at the page cap

Rule: `pagination-kit.md`.

- Removing the page cap for a `maxSkip` bound: a new config key for a window that search and filters already reach.

### The email local part holds letters, digits, `-`, `_`, and `.`

Rule: `dto.md`, Shape.

- `+`: no large provider's primary address holds it, and a plus alias lets one mailbox open many accounts.
- The full RFC 5322 character set: addresses stay plain.
- Refusing `.`: it refuses most work addresses.

### The workspace id travels in the `x-workspace-id` header

Rule: `guards.md`, Guards.

- A `:workspaceId` route param: every workspace-scoped path would carry the id, where a header lets a client switch its active workspace without rewriting a path.

### A generated or config-windowed analytic route takes no window from the client

Rule: `analytic.md`, On request or generated.

- Reading the snapshot for the configured window and computing any other window on request: the expensive path stays reachable and two code paths are kept.
- A client `windowMs` on an on-request signal: the signal runs on request because its index bounds it to the configured window, and a wider one is a scan.

### An analytic endpoint answers a question an operator acts on

Rule: `analytic.md`.

- One endpoint per activity-log action: each is one indexed count under another name, and the surface grows with the action enum while no reader acts on the number.

### A list sorts by a named preset the backend defines

Rule: `pagination.md`.

- `field:direction` from the client: the client must know the backend's fields and directions, and a default must be kept inside an allow-list beside it.
- A `defaultOrderBy` of terms kept inside a field allow-list: two constants to keep in step where one constant names the presets.
- A required `default` key in every constant: its name says nothing about the order, and the same terms under a second name (`latest`) duplicate it.
- Preset names as plain keys of the constant: each name is a magic string, and the request DTO reaches the names only through a cast of `Object.keys`.
- A metadata fallback (`''`, `[]`) when a paginated route left no store entry: it hides the route's missing store merge and answers a sort that never ran.
- A runtime check of the default: a wrong default shows only on a request, as a 500.

### A generated analytic list defaults to `value` desc through its `highestValue` preset as `defaultOrderBy`

Rule: `pagination.md`.

- The snapshot repository swapping in its own sort: the response metadata would name a sort the data does not follow.
- The kit default, `createdAt` desc: `createdAt` is the write time of a row's batch, so the list runs in reverse write order, which says nothing about the signal.

## Response headers

### A content security policy on every response, with its own policy on the docs path

Rule: `security.md`, Response headers.

- No policy on the docs path: the docs page would be the one response outside the standard.
- No policy at all on a JSON API: ASVS requires a global policy on every response whatever the body type.

### `*` is refused as a CORS origin in production only

Rule: `config.md`.

- Refused in every environment: every local setup would need an origin list for clients whose origin changes.
- Allowed everywhere: the standard requires an allowlist for sensitive responses.

## Files and import

### The browser uploads straight to S3 through a presigned URL

Rule: `file.md`, S3 presign.

- A multipart upload through the API, then a server-side put: the bytes would cross the API, holding its memory and request time for every upload.

### A presigned PUT signs content-type, content-length, and host only; encryption at rest is the bucket default

Rule: `file.md`, S3 presign.

- `ServerSideEncryption: 'AES256'` and `ContentDisposition: 'inline'` on the presign command: each becomes a signed header the client must send, and the presign response does not name them, so a PUT with `content-type` alone answers 403.
- `AES256` hoisted into the query string through `hoistableHeaders`: S3 applying server-side encryption from a query parameter is unproven, and the bucket default already encrypts every object.

### A multipart upload takes S3's default full-object checksum

Rule: `file.md`, S3 presign.

- A SHA-256 composite checksum per part: the browser hashes each part and the API presigns with that hash, a round trip per part, for a family no feature calls.
- A full-object CRC from the client: the browser needs a CRC library, where S3 computes the same check itself.

### The S3 client sends a request checksum only where S3 requires one

Rule: `file.md`, S3 presign.

- The SDK default `WHEN_SUPPORTED`: a presign hashes an empty body into the URL.
- A second `S3Client` for presigning: a second mutable client field on `AwsS3Service`, which `injectable.md` does not allow, and a second client configuration to keep in step.

### Admin import and export are jobs

Rule: `login.md`; `file.md`, CSV and PDF export.

- Synchronous import: hashing up to fifty passwords and one bulk transaction would hold the request open.
- A synchronous export answering the file: the response being the file saves a download step, but the read and the CSV hold the request open, which caps an export at 500 rows.

### Export files live in one temporary folder that a bucket lifecycle rule expires

Rule: `file.md`, CSV and PDF export.

- A delete job per file: one lifecycle rule on the folder removes every module's export files with no job.
- A general export module: one export exists, and the kit promotes a concept with three callers (`layering.md`, Levels).

### An export download link is a presigned URL sent by email, valid for 24 hours

Rule: `file.md`, S3 presign.

- A short-lived link: it is dead before the email is opened.
- A status route answering the link: the email already delivers the link, so the status route only adds a route the client polls.

### S3 without bucket versioning

Rule: `file.md`.

- Version-aware list and delete: the bucket is not versioned by design.

### A file import route documents its errors through `@FileImportSingle`

Rule: `file.md`, CSV import; `http.md`.

- `DocErrors` on the import route's controller method: a controller calls no `DocErrors`.
- An import option on `FileUploadSingle`: a knob on the upload decorator for one route kind.

### Every presigned upload deletes the object it refuses

Rule: `file.md`, S3 deletes.

- No delete row for a size refusal, trusting the presign cap and the signed ContentLength: every presigned upload cleans up what it refuses the same way, and an object that lands through a path no cap guards would stay in the bucket.

### A confirm request carries the key, never the size

Rule: `file.md`, S3 presign.

- `size` kept in the create, update-content, and add-content bodies and ignored: a field the client sends and the server never reads is dead wire surface, and the photo confirm already takes `{ key }` alone.

### A failed confirm of several objects reads every object, then deletes the refused ones only

Rule: `file.md`, S3 presign; `concurrency.md`.

- Every object of the failed request deleted: an accepted object lets the admin retry the create with its key, with no re-upload.
- The reads under `Promise.all`, failing on the first rejection: a missing key would skip the refused objects' delete rows and leave them in the bucket.

### No antivirus scanner

Rule: `file.md`, Upload validation is a pipe.

- A ClamAV container with a scan job and a quarantine state: it adds a container to both compose files, a queue, and a photo state every client must handle, for files that are already signature-checked images and text templates.
