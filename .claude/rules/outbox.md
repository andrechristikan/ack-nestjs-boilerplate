---
paths:
    - 'src/common/outbox/**'
    - 'src/common/queue/**'
    - '**/processors/**'
    - 'src/configs/outbox.config.ts'
---

# Outbox

Effects, writing, and payloads: `effects.md`.

`OutboxModule` is `@Global()` and imported by no feature module, and no kit port abstracts `OutboxService`; `OutboxRepository` is the kit's one repository, over an infrastructure model. `OutboxModule` registers its own queue, `EnumQueueName.outbox`; its `OutboxQueue` declares the sweep and the scrub and takes no enum-value token, since no row targets the `outbox` queue. `OutboxProcessor` awaits `OutboxService.sweep()` or `scrubExpired()`.

## Dispatch

- `OutboxService` enqueues a transaction's buffered rows from memory (a stored `pending` row a keyed add answered included) and the sweep's rows through `QueueBase.enqueue` on the queue class that owns `row.queue`, resolved by `ModuleRef.get(row.queue, { strict: false })`; each queue class a row targets, every one but `OutboxQueue`, is provided under its queue's enum value (`module-files.md`, Module files).
- Dispatch never throws and never changes the response. A failed enqueue leaves the row `pending` and writes one `warn` each time, a connection error included, and raises no Sentry issue.
- The sweep runs every `outbox.sweepIntervalInMs` and once at boot, and its reads filter on no queue or job name:
    - it stamps `sweptAt` on every row its two reads return before it reconciles and dispatches; a row it cannot move keeps its state, with no attempt counter and no `failed` stamp;
    - it re-dispatches up to `outbox.sweepBatch` rows `pending` longer than `outbox.pendingAfterInMs`, swept longest ago first (`sweptAt`, never-swept first), then oldest, which recovers a row an instance that died after its commit left `pending`;
    - it reads up to `outbox.sweepBatch` rows `enqueued` longer than `outbox.enqueuedAfterInMs`, swept longest ago first, then oldest, and reads each one's job through `QueueBase.getJobState(idempotencyKey)` on its queue class (`queue.md`, Where things live): `completed` stamps the row `completed` with the job's `attemptsMade`, `failed` stamps it `failed` with its `attemptsMade` and `failedReason`, any other state leaves it;
    - rows with no job go out with the pending rows in one dispatch.

## Processing

- `OutboxProcessorBase.process` loads the row of a job whose data holds an `outboxId` (`queue.md`, Where things live) and passes `row.data` and the id to `handle(job, data, outboxId)`. A job scheduler tick carries no `outboxId`, has no row, and passes `job.data` and `null`. A missing row and a scrubbed one (`scrubbedAt` set) each throw an `UnrecoverableError` and stamp nothing, so `handle` never receives an emptied payload. A use case that records step state takes `execute(outboxId, data)`; step state that must commit with a step's writes goes through `OutboxService.replaceDataInTx(tx, outboxId, data)` in that transaction, any other through `replaceData`. Each writes the whole payload, the data `handle` received with the step's changes spread over it, and reads no row first.
- Once the payload is loaded, the base stamps the row `completed` with its attempts on return, and `failed` with its `lastError` on the last attempt or an `UnrecoverableError`. A retrying job stays `enqueued`. A stamp that fails logs one `warn` and leaves the job's outcome as it is; the row stays `enqueued` for the reconcile.
    - `lastError` is the error's identifier chain, built by `OutboxProcessorBase.describeFailure` (`src/common/outbox/bases/outbox.processor.base.ts`): each `cause` level's `name` with its `statusCode` (an `AppBaseException`) or its own `code`, a level with neither its `name` alone, joined by a spaced `>`, never a message (`AppUnknownException 50000 > MessageRejected`).
    - The `Job failed` job-log line carries the same string; `lastError` is never read back from that line or carried in the thrown error's message.
    - A row the sweep reconciles holds BullMQ's `failedReason` instead (Dispatch): a message path, a resolved message, or BullMQ's stall reason, never provider text.

## Retention

- An `Outbox` row is never deleted, so its key keeps deduplicating.
- The `scrubExpired` job (`outbox.scrubExpiredCron`) scrubs every `completed` or `failed` row whose `updatedAt` is older than `outbox.retentionInMs` and whose `scrubbedAt` is `null`, with one `updateMany`: `data` `{}`, `lastError` `null`, `scrubbedAt` now. The row keeps its queue, name, key, status, attempts, and timestamps, `updatedAt` aside; `OutboxService.addManyInTx` writes `scrubbedAt: null`.
