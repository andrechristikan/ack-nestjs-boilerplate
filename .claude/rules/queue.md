---
paths:
    - '**/processors/**'
    - '**/*.processor*.ts'
    - 'src/common/queue/**'
    - '**/queues/**'
    - '**/*.queue.factory.ts'
    - '**/*.process-*.use-case.ts'
    - 'src/modules/notification/**'
---

# Queues

BullMQ runs on two clients `RedisModule.forRoot()` owns on `redis.queue.url` (`cache.md`); never open another Redis client. Every queue inherits `QueueModule.forRoot()`'s producer client (`RedisQueueClient`, `<app>-<env>:queue`): `enableOfflineQueue: false`, `redis.queue.connectTimeoutInMs`, `redis.queue.maxRetriesPerRequest`, no `keyPrefix`; an enqueue against a down Redis rejects fast. Every worker runs on `RedisQueueWorkerClient` (`<app>-<env>:processor`), which keeps the offline queue on and `maxRetriesPerRequest: null`.

## Where things live

- `src/common/queue/`, the kit, holds `QueueModule.forRoot()` (`queue.module.ts`), whose one `BullModule.forRootAsync`, no `configKey`, carries the producer client, `prefix`, and the shared `defaultJobOptions` (`queue.job.*`); `@QueueProcessor()` (`decorators/queue.decorator.ts`); `QueueWorkerFactory` (`factories/queue.worker.factory.ts`); `QueueBase` and `QueueWorkerBase` (`bases/`), `QueueBase` giving a queue class `enqueue(rows)`, one `addBulk` of `{ outboxId }` jobs with `jobId` the row's `idempotencyKey`, and `getJobState(jobId)`, returning `IQueueJobState` (`state`, `attemptsMade`, `failedReason: string | null`), or `null` for no job, and the protected `schedulers()`, returning `IQueueScheduler[]`, `[]` unless the queue class overrides it; `QueueException`, `IQueueResponse`; `EnumQueuePriority` and `EnumQueueJobState` (`enums/queue.enum.ts`).
- Every queue is a member of `EnumQueueName` in `prisma/schema.prisma`, which types `Outbox.queue`; the value is the Redis queue name. No module declares a queue enum. Each queue's jobs, scheduled ones included, are one enum, `Enum<Module>[<Concern>]Process`, in the owning module's enum file (`EnumSessionProcess`, `EnumNotificationEmailProcess`); the value is the job name, and a name several queues run (`purgeExpired`, `send`) is a member of each one's enum.
- The owning feature registers its queues in `<module>.module.ts`: `imports: [BullModule.registerQueueAsync({ name: EnumQueueName.<member>, useClass: <Module>[<Concern>]QueueFactory })]`, one call per module, run once however many modules import it. A queue registered in the kit or a direct `BullModule.registerQueue` is the defect, the cache kit's `cache` and the outbox kit's `outbox` queues aside (`cache.md`, `outbox.md`). No code writes `bullmq:worker_metadata`, sets a worker `configKey`, or builds workers through a kit `DiscoveryService` registrar.
- Each queue has its own factory, `factories/<module>[.<concern>].queue.factory.ts` in the owning module, no shared base, returning `defaultJobOptions` alone from its module's one `queue` object: every factory reads `maxAttempts` (BullMQ's `attempts`), `keepLogs`, `removeOnCompleteAgeInSeconds`, and `removeOnFailAgeInSeconds`, the first queue `backoffDelayInMs` (exponential `backoff`), each further queue `<concern>BackoffDelayInMs` (`notification.queue.emailBackoffDelayInMs`); health's factory returns `{}`.
- `queues/<module>[.<concern>].queue.ts` exists for every queue a job enters: one class, extending `QueueBase`, holding the queue's effect builders and recurring jobs (`layering.md`, Roles). `HealthQueueIndicator` checks health's own queue (`EnumQueueName.health`) has a ready client; no job enters it.
- The token of a queue class a row targets is the enum value itself (`module-files.md`, Module files), built by no function and no per-queue constant, and read by `OutboxService` alone (`outbox.md`, Dispatch). `@InjectQueue(<queue enum>)` is BullMQ's own token (`BullQueue_<name>`) and yields the BullMQ `Queue`.

## Enqueuing

A side effect is an outbox effect its queue class builds (`effects.md`), enqueued after the commit through `QueueBase.enqueue` (Where things live).

- A recurring job (`expireStaleInvites`, `cleanupStaleTokens`, `OutboxQueue`'s `sweep` and `scrubExpired`) is an `IQueueScheduler` entry in its queue class's `schedulers()`: id, repeat options, and job template. `QueueBase.onModuleInit` upserts only a declared scheduler that is missing, has changed, or holds no pending run; then removes every other scheduler of the queue, which drops its next delayed job, one log line per removal; a rejection fails the boot. `QueueBase` walks no cron slots, removes no finished job before an upsert, and sets no `removeOnComplete` on a scheduler template; a queue class may set it on its own scheduler (`OutboxQueue`'s `sweep`).
- A sweep whose cutoff is now-relative (`expireStaleInvites`, `cleanupStaleTokens`) is live by design.
- The `user` module runs two queues: `user` (`deletePhoto`, `deleteImport`, `importByAdmin`, `exportByAdmin`, `deleteSelf`, `revokeSocialToken`) and `userAuth`, whose `UserAuthQueue` declares `purgeExpired`, processed by `UserAuthProcessor`, so the purge never waits behind a long `user` job.
- Each module purges its own expiring rows with a daily `purgeExpired` job on its own queue (`<namespace>.purgeExpiredCron`): its process use case calls its services' `purgeExpired`, one per expiring model, a module with no queue gains one; never a delete on issue or consume (`AuthSocialNonce` aside, `login.md`).
- The `analytic` queue's `AnalyticQueue` declares one scheduler per `EnumAnalyticSnapshotSignal` member, id `refreshSnapshot:<signal>`, data `{ signal }`: the one recurring job that carries data.

## Messages

Paths, the `[<channel>.]` segment, and language: `i18n.md`.

- Text for an internal reader (a job return value, a job failure, a side-effect description) resolves in `message.defaultLanguage`: `setMessage(path, { properties })` with no `customLanguage`.
- `IQueueResponse.message` is `setMessage('<module>.queue.[<channel>.]<process>', { properties })`, built by the use case the processor calls, or by a kit processor itself.
- A `QueueException` message is built by its thrower: `exceptions.md`, Messages.

## Processors

- A processor carries `@QueueProcessor(EnumQueueName.<member>, options?)` and extends `OutboxProcessorBase` (`src/common/outbox/bases/outbox.processor.base.ts`).
- Every worker runs BullMQ's default of one job at a time: the options carry no `concurrency`, no config key sets one, and a limiter stays.
- The base owns `process(job)`: the job-log lines (never `job.data`) and the try/await/catch. Its catch writes the failure line and the one error log, turns a `QueueUnrecoverableException` or a `HelperDecryptFailedException` into `UnrecoverableError` (`cause` the error), rethrows `QueueException`, `AppBaseException`, or `UnrecoverableError` as is, and throws anything else through the protected `throwUnknownException(error): never`: a `QueueException` with the `queue.error.unknown` message, `isFatal` `true`, and the error as `rawError`.
- Subclasses implement `handle(job, data, outboxId)`, `data` and `outboxId` read as `outbox.md`, Processing, states: type `job` with its queue's process enum whole, switch on `job.name`, await one use case's `execute` (never a bare `return this.<x>UseCase.execute()`), which runs the whole job as one flow (`use-case.md`, Jobs), and map no exception: a hopeless failure is the use case's `QueueUnrecoverableException`.
- `QueueException` carries no `isRecoverable` flag.
- `default` calls the base's `this.throwUnknownProcess('<module>.queue.[<channel>.]error.unknownProcess', job.name)`, which throws the fatal `QueueException` with property `process`, never a use-case or service method, returning no `IQueueResponse`; a payload the processor rejects (a missing `outboxId`) throws through the base's `this.throwUnrecoverable('<module>.queue.error.<descriptor>')`.
- A processor's constructor takes use cases only and calls `super()`; `OutboxProcessorBase` takes `SentryService`, `MessageService`, `OutboxService`, and `ConfigService` itself, by property injection (`injectable.md`).
- Of the kit processors, `CacheProcessor` injects its own `CacheService`, and `OutboxProcessor` declares no constructor and reads the base's `outboxService`.
- A failed job reports to Sentry once, on its last attempt (`attempts >= maxAttempts` or `UnrecoverableError`), from the catch of `process`, so the report carries the job's trace and breadcrumbs. `onFailed` runs for the same failure after it, and the SDK ignores an error object it has captured, so `onFailed` adds a report only for a failure BullMQ decides alone: a stalled job, or the bare error when BullMQ hands it no job. `reportFailure` skips a `QueueException`, itself or the `cause`, whose `isFatal` is false; retries run either way.
- Neither processor nor use case adds a logger or log-and-rethrow.
- A job may run again (retry, BullBoard, operator re-run): its handler is idempotent, deciding the same every attempt.
- A job with no per-step state whose handler commits once (the admin import and export, `UserProcessImportByAdminUseCase`, `UserProcessExportByAdminUseCase`) records its result on its outbox row in that transaction and, on a later run, returns the recorded result and writes nothing.

In `<module>/interfaces/`, the envelope is `I<Module>[<Channel>][Bulk]QueuePayload<T>` and the data is `I<Module><Action>Payload`, `I<Module><Action>EncryptedPayload` once a field is encrypted. A queue, job-name, or payload-field rename changes every producer, processor, and payload type at once. Procedure: `.claude/skills/ack-build/references/add-queue.md`.

## Notifications

Channels, producers, recipients, fan-out, and the term-policy broadcast: `notification.md`.
