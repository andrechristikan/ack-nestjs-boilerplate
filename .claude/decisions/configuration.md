# Configuration decisions

## Environment and config

### An environment key is its config path

Rule: `config.md`, Names.

- The same words under a free prefix (`CACHE_REDIS_URL` for `redis.cache.url`): no spec can check it, and a reader still searches for the file that reads the key.

### A config value whose bare segment loses its subject gets a flattened key

Rule: `config.md`, Names.

- The bare segment as the field (`windowInMs` for `analytic.fraud.credentialStuffing.windowInMs`): a class reading several signals holds several fields of one name, and none says which signal it bounds.
- An earlier segment prefixed to the field over sibling objects of one group repeating key names (`credentialStuffingWindowInMs` over `analytic.fraud.credentialStuffing.windowInMs`): the key and the field holding it are two spellings, and a search for one misses the other.

### A feature's numeric policy lives in flag metadata, bounded by zod

Rule: `feature-flag.md`, Metadata.

- Config only: an operator changes a limit, an attempt budget, or a lock duration only through a deploy.
- A config key as the fallback for a missing number: one value would have two sources.
- A bound constant checked in the service: the metadata keys are unique across flags, so the request schema holds every bound.
- A reader that clamps: the stored value and the applied one differ, and the admin is not told.

### Sentry has its own namespace, with sample rates from the environment

Rule: `config.md`, Layers and Names.

- Paired `...SampleRate` and `...SampleRateProduction` config keys: a value that differs per deployment is an environment value written twice.
- Sentry under `logger`: `SENTRY_DSN` would not equal its config path.

### A CDN key holds a full URL

Rule: `config.md`, Names.

- A bare host with the scheme prepended in config: a pasted CloudFront URL becomes `https://https://…`, and the key cannot be validated as a URL.

### JWT lifetimes, the default language, the timezone, and URL versioning are config

Rule: `config.md`, Layers.

- Environment keys: each value is the same in every deployment, and every other duration is a config literal.

### Sentry loads through a deferred entry

Rule: `config.md`, Files.

- `node --import ./dist/instrument.js` on every command: each start script, each seed script, and the image `CMD` repeat the flag.
- A static `import '@instrument'` above the application imports: in ESM the whole static graph loads before the instrument module runs, so the instrumented libraries are loaded unpatched.
- One bootstrap file per entry: two files would repeat the failure handler.

### Sentry scrubs streamed spans in `beforeSendSpan`

Rule: `logging.md`, the `LoggerSensitiveFields` bullet.

- `traceLifecycle: 'static'` with `beforeSendTransaction`: the SDK marks `beforeSendTransaction` for removal in v12, so the scrub would move at that upgrade.

### Sentry collects the incoming request body only

Rule: `logging.md`, the `LoggerSensitiveFields` bullet.

- The SDK defaults (incoming and outgoing request and response bodies): a response body carries access and refresh tokens and contact values no scrub constant names, while the method, URL, and status code locate a failure.

### A log line and Sentry keep a URL whole, redacting sensitive param names and query keys

Rule: `logging.md`, the URL rule bullet.

- Masking every dynamic path segment: it hides the ids a failure is traced by, while no credential sits in a path (`security.md`).
- Deleting the query: it hides the paging and filter input of the failing request.
- Masking a path that matches no route: no param name exists to judge it by.
- The request log's `route` as the actual URL beside separate `query` and `params` fields: the template groups a route's lines, and the fields would repeat the URL.

### Sentry's user is the actor id only

Rule: `logging.md`, the Sentry user bullet.

- The user in the filters' `captureContext`: only error events would carry it, and the request's spans and logs would not.
- `userInfo` on: it adds the client IP.

### Firebase and social sign-in (GitHub, Google) boot without their provider, and no integration is probed at boot

Rule: `config.md`, Files; `login.md`.

- Failing the boot when Firebase or a social sign-in provider (GitHub, Google) is unset: a project built from the boilerplate could not start without accounts it may never use.
- A reachability probe at boot: a third party's outage would stop every deploy and restart.

### S3 and SES are required, their keys following AWS's own required set plus both bucket ARNs

Rule: `config.md`, Files; `dto.md`, Shape; `docker.md`, Local.

- Keeping them optional: every account with MFA off needs the email code for each re-authenticated action, so without SES no such account completes one, and the mandatory `changeMfa` alert sends nothing.
- Keeping them optional: an optional S3 and SES hide from someone reading the code that the app depends on them.
- Making every AWS key required: an endpoint, a CDN URL, and the SES identity ARN are overrides or additions in AWS itself.
- Deriving the bucket ARN from the bucket name (`arn:aws:s3:::<bucket>`): the `aws-cn` and `aws-us-gov` partitions use another prefix.
- LocalStack in compose for local development: each developer uses their own AWS dev account; a random value boots the app, and a template seed, an upload, or an email then fails.

### Each AWS service runs on its own minimal key, and a setup seed on a pair holding only its actions, passed to its run alone

Rule: `seeding.md`, Anatomy.

- A bucket policy statement granting the runtime principal `s3:*`: a leaked runtime key could rewrite the bucket policy and CORS or delete the bucket.
- A setup AWS key set in the app env: every running instance would carry credentials only a one-off seed uses.
- A full-access key for a seed run: a seed sends a handful of setup commands, and a leaked full-access key reaches every resource of the account.
- Swapping the setup pair into the app env file for the run: a running instance reading the same file boots on the setup pair if it restarts during the run.
- Infrastructure as code for the buckets, their policies, and the IAM identities: not ready.

### The AWS kit returns its own shapes, never an SDK output

Rule: `config.md`, Files.

- Returning the SDK output types: every caller and every spec builds a fake `$metadata: {}`, and a caller depends on AWS field names.
- Converting SES only: S3 and SES would differ.

### An unset optional integration answers 501

Rule: `exceptions.md`, The hierarchy.

- 404: the route exists, and a client cannot tell the answer from a wrong address when the deployment lacks the capability.
- 503: it reads as a temporary outage, so clients and load balancers retry a request that fails until the configuration changes.
- 409 or 422: the request is valid, and the server is the side not ready.
- Keeping 501 out of Sentry: a Google sign-in called with its provider unset in production is an operator fault worth a report.
- A report once per exception class per window: the count of requests that hit a missing credential is lost.

### The AWS kit maps every SDK error once: a not-found answer to its result, any other client fault to `AppUnknownException`, a server or network fault to `AwsUnavailableException`

Rule: `config.md`, Files.

- Letting a client fault leave the kit raw: callers would depend on SDK error classes.
- Every SDK error answering 503: a missing object key, which its method answers with `null` or `false`, would answer 503.

### Feature flags are seeded, with keys the code names

Rule: `feature-flag.md`, Restrictions.

- Admin create and delete of flags: every key is an enum member the code reads, so a flag created at runtime gates nothing and a deleted one leaves its guard with no row to read.

### A flag's targets are the join model `FeatureFlagTarget`

Rule: `feature-flag.md`, Rollout and targeting.

- A two-sided relation list (`User.featureFlagIds`): every target change writes an id array on the flag and on each user row.

### A flag's target check counts a soft-deleted user's row

Rule: `feature-flag.md`, Rollout and targeting.

- Refusing a deleted user's id: a status update that sends the stored list back answers 404 with no id named.
- Removing the target rows in the account deletion job: a new service method, a repository method, and a cache invalidation for a row that gates nothing.

### A `{placeholder}` pattern the project fills is config

Rule: `config.md`, Files.

- Nonce patterns as enum members (`EnumWorkspaceNoncePattern`) or constants (`WorkspaceInviteNoncePattern`): a filled pattern lives in config alone, so one place holds every format.

### `DATABASE_DEBUG_ENABLED` is refused in production

Rule: `config.md`.

- Refusing `LOGGER_LEVEL=debug` and `LOGGER_PRETTY_ENABLED` as well: the level and the format are operating choices, and neither writes query content.

## Constants and literals

### A value read at decoration or schema-definition time is a constant

Rule: `config.md`, Layers.

- Moving a bound the schema reads into config, with the exact check in a service: the schema loses its bound and the OpenAPI document its number.
- A config function imported at module scope: config would be read outside `ConfigService` in every schema and decorator file.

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
