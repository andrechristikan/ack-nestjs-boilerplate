# Add a queue or a job

Invariants: `.claude/rules/queue.md`, `.claude/rules/outbox.md`, `.claude/rules/effects.md`. Reference implementation: the `workspace` queue (schedulers and one outbox job) and the `notificationEmail` queue (many jobs, encrypted fields, a rate limiter). Framework files live in `src/common/queue/` and `src/common/outbox/`.

## New queue

1. Name it: add a member to `EnumQueueName` in `prisma/schema.prisma` and run `pnpm db:generate`; its value is the Redis queue name. Add its process enum, `Enum<Module>[<Concern>]Process`, to the module's enum file (`src/modules/workspace/enums/workspace.enum.ts`).
2. Config (`.claude/rules/queue.md`, Where things live): a module whose config has no `queue` object adds one, its values copied from a sibling module's `queue` object; a further queue of a module adds only its `<concern>BackoffDelayInMs`.
3. Factory: `src/modules/<module>/factories/<module>[.<concern>].queue.factory.ts`, class `<Module>[<Concern>]QueueFactory`, `implements RegisterQueueOptionsFactory` (`src/modules/workspace/factories/workspace.queue.factory.ts`; `.claude/rules/queue.md`, Where things live).
4. Register in the feature's `<module>.module.ts`: `.claude/rules/queue.md`, Where things live (`src/modules/workspace/workspace.module.ts`).
5. Queue class: `queues/<module>[.<concern>].queue.ts`, `@Injectable()`, `extends QueueBase` (`src/common/queue/bases/queue.base.ts`), constructor `(@InjectQueue(EnumQueueName.<member>) protected override readonly queue: Queue, private readonly configService: ConfigService)`, `configService` only where it reads a key, with `super(queue)` (`src/modules/workspace/queues/workspace.queue.ts`), provided under its queue's enum value too (`.claude/rules/module-files.md`, Module files).
6. Processor: `processors/<module>[.<concern>].processor.ts`, `@QueueProcessor(EnumQueueName.<member>, options?)`, `extends OutboxProcessorBase` (`src/common/outbox/bases/outbox.processor.base.ts`), constructor `(private readonly <x>UseCase, ...)` with `super()`, `protected async handle(job, data, outboxId)`, `job` typed with its queue's process enum, switching on `job.name` and awaiting one use case's `execute` per case (`src/modules/workspace/processors/workspace.processor.ts`). `default` and a rejected payload: `.claude/rules/queue.md`, Processors. Worker options such as a limiter go in the decorator's second argument (`src/modules/notification/processors/notification.email.processor.ts`).
7. Use case per job: `use-cases/<module>[.<concern>].process-<action>.use-case.ts`, class `<Module>[<Concern>]Process<Action>UseCase` implementing `IAppUseCase<[<execute params>], IQueueResponse>`, injects `MessageService`, `execute(data)` takes the payload `handle` passes and calls a service, returns `IQueueResponse` with `message: this.messageService.setMessage('<module>.queue.[<channel>.]<process>', { properties })`, and throws `new QueueException(this.messageService.setMessage('<module>.queue.[<channel>.]error.<descriptor>', { properties }), true)`, or `(message, true, error)` to carry the cause, the channel segment present only where the module runs several queues (`src/modules/workspace/use-cases/workspace.process-expire-stale-invites.use-case.ts`; `.claude/rules/queue.md`, Messages).
8. Use-case module: `<module>.use-case.module.ts` providing and exporting the use cases, importing `<Module>Module` unless the feature is `@Global()` (`src/modules/workspace/workspace.use-case.module.ts`).
9. Aggregate: add the processor to `providers` and the use-case module to `imports` of `src/router/processor/router.processor.module.ts`.
10. Messages: `.claude/rules/i18n.md`, the producer table's queue rows, in `src/languages/<lang>/<module>.json`, every language.

## New job on an existing queue

1. Job name: a member of its queue's process enum, with no schema edit and no `pnpm db:generate`.
2. Payload in `<module>/interfaces/<module>.interface.ts`, camelCase fields, named as `.claude/rules/queue.md`, Processors, gives (`IWorkspaceSoftDeletePayload`, `src/modules/workspace/interfaces/workspace.interface.ts`).
3. Producer. A side effect of a write is an outbox effect: a `<action>Effect` method on the owning module's queue class returns the job's `I<Module><Action>Effect`, declared in the owning module's interface file, with its priority and `idempotencyKey` (`.claude/rules/effects.md`, Effects). A recurring job is an entry in the queue class's `schedulers()` instead (`src/modules/workspace/queues/workspace.queue.ts`; `.claude/rules/queue.md`, Enqueuing). Sensitive fields: `.claude/rules/effects.md`, Payloads (`NotificationQueue.notifyEffect`).
4. Processor case: one `case` awaiting the use case's `execute` (`src/modules/notification/processors/notification.email.processor.ts`). A rejected payload throws through `this.throwUnrecoverable(<path>)`; a failure no retry fixes is the use case's `QueueUnrecoverableException` (`.claude/rules/queue.md`, Processors).
5. Use case: `execute(data)` translates the payload and calls the service (`src/modules/workspace/use-cases/workspace.process-expire-stale-invites.use-case.ts`); the `IQueueResponse` carries the `<module>.queue.[<channel>.]<process>` message, built as New queue step 7 states, its keys added per step 10.
6. Caller: an effect goes into the caller's transaction (`.claude/rules/effects.md`, Writing); a caller in another module injects the owning queue class (`.claude/rules/layering.md`, Levels).

## Verify

When the dispatch names a boot, run it in the Docker `apis` container (`.claude/references/boot.md`): the worker registers there. Check the boot log for the `<Module>UseCaseModule dependencies initialized` line, BullMQ logging no line per worker.

Specs: an effect builder asserts queue, name, data, priority, and key; the queue class asserts what `.claude/rules/test-doubles.md`, Per layer, lists; a use case asserts the hand-off and the message path it resolves; the `OutboxProcessorBase` spec covers `throwUnknownProcess` and `throwUnrecoverable` (the processor file gets no spec: `.claude/rules/testing.md`, Layout and runs). BullBoard shows the queue at the port in `docker-compose.yml`.
