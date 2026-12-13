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

### A DTO is a zod schema and its inferred type

Rule: `dto.md`.

- DTO classes with class-validator, class-transformer, and `@nestjs/swagger` property decorators: the runtime check, the static type, the response strip, and the OpenAPI shape would be parallel declarations that drift, where one schema yields all four.

### A route is an action path under a scope prefix

Rule: `http.md`, Route path shape.

- REST resource routes with the scope decided by guards (`PATCH /users/:id`): an action segment keeps several writes on one resource apart, and a scope prefix lets one router module mount one guard family.

### An update is a full replace, a settings group's write-only field aside

Rule: `null-safety.md`, Update and create.

- PATCH semantics (optional fields, an omitted field left unchanged): a partial update needs a third "unchanged" state beside a value and `null`, the omit-or-null ambiguity the null rules remove.

### A settings group is read by its own `GET` route and written by its own `PATCH` update route, its write-only field optional with no route of its own and cleared by the group's rule, and the group has no create route and no route deleting it

Rule: `http.md`, Controllers.

- A route of its own for the write-only field: setting it up or rotating it beside a readable change takes two requests, and a rule across fields (`aiEnabled` needing a stored key) orders them.
- A clear or delete route for the write-only field: a second write route beside the `PATCH`, and its name reads as deleting a setting the system created; the group's own state clears the field instead.
- Every field optional in the `PATCH`: an optional field cannot also be nullable (`null-safety.md`), so a readable field could not be cleared.
- An explicit action per write-only field (`{ action: 'keep' | 'set' | 'clear' }`): the frontend sends an object for one field, where absent and a string state the two cases a form needs.
- A batch upsert of key and value pairs (`{ settings: [{ key, value }] }` for workspace settings): one untyped body carries every field, its values checked only in the service.
- JSON Patch: each operation names a path, where the typed `PATCH` body already states each field's one operation.
- A delete route for the group: its row exists from the owner's creation, so a delete removes a row its update then cannot find.
- A generic per-key route (`PUT /setting/:key/update` with `{ value }`) and a list of every key: one untyped body serves every setting, its value is checked only in the service, and no group gets a typed request or response DTO, Swagger showing one generic shape.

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

### Analytic endpoint scope

Rule: `analytic.md`, On request or generated.

- One endpoint per activity-log action: each is one indexed count under another name, and the surface grows with the action enum while no reader acts on the number.
- Reading the snapshot for the configured window and computing any other window on request: the expensive path stays reachable and two code paths are kept.
- A client `windowMs` on an on-request signal: the signal runs on request because its index bounds it to the configured window, and a wider one is a scan.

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

### S3 presign signing and checksums

Rule: `file.md`, S3 presign.

- `ServerSideEncryption: 'AES256'` and `ContentDisposition: 'inline'` on the presign command: each becomes a signed header the client must send, and the presign response does not name them, so a PUT with `content-type` alone answers 403.
- `AES256` hoisted into the query string through `hoistableHeaders`: S3 applying server-side encryption from a query parameter is unproven, and the bucket default already encrypts every object.
- A SHA-256 composite checksum per part: the browser hashes each part and the API presigns with that hash, a round trip per part, for a family no feature calls.
- A full-object CRC from the client: the browser needs a CRC library, where S3 computes the same check itself.
- The SDK default `WHEN_SUPPORTED`: a presign hashes an empty body into the URL.
- A second `S3Client` for presigning: a second mutable client field on `AwsS3Service`, which `injectable.md` does not allow, and a second client configuration to keep in step.

### Admin import and export are jobs

Rule: `login.md`; `file.md`, CSV and PDF export and S3 presign.

- Synchronous import: hashing up to fifty passwords and one bulk transaction would hold the request open.
- A synchronous export answering the file: the response being the file saves a download step, but the read and the CSV hold the request open.
- A delete job per file: one lifecycle rule on the folder removes every module's export files with no job.
- A general export module: one export exists, and the kit promotes a concept with three callers (`layering.md`, Levels).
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

### Removing a profile photo the user does not have answers 200 and writes nothing

Rule: `file.md`, S3 deletes.

- A 4xx failure with its own status code: it allocates a status code and a message for a case every client handles the same way as success.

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
