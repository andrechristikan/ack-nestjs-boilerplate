# A side effect is an outbox row written in the transaction of the action that causes it

Every side effect is an `Outbox` row that commits with its action's write, inserted once by a before-commit callback and dispatched from memory by an `afterCommit` callback, and the sweep sends a row the dispatch missed. The owning module's queue class is its side-effect entry: it builds the effect and enqueues the committed row. The side effects a job's flow may add are a closed list, and lint narrows a processor use case's own queue imports by folder.

## Considered Options

- No outbox, a post-commit enqueue: a crash or a Redis outage between commit and enqueue loses the side effect, and nothing sends it again.
- A thin outbox deleting rows after enqueue, or a cleanup job: the database keeps every side effect's history, and a completed job already leaves BullMQ on its own.
- Deleting rows after the retention: an old idempotency key inserts again, and a once-per-subject send can repeat.
- The payload copied into the job: BullMQ is the worker and the database holds the data.
- `@nestjs/event-emitter`: in-memory events add a second, non-durable mechanism whose `suppressErrors` default swallows listener failures.
- `@nestjs/cqrs`: it adds the same second, non-durable in-memory mechanism.
- Only `notification` and kit jobs in a job's flow: it forbids an activity entry and a stored-object delete from a job.
- Any module's job called a side effect: a domain write hides in a queued job.
- A lint list of queue class names: every new kit queue edits it.
- The reviewer alone enforcing the closed list: a breach waits for a review where the lint fails it at once.
- A non-transactional add after the statement: a crash or a MongoDB failure between the two loses the effect the outbox exists to keep.
- A transaction wrapper on the outbox service that opens the transaction and dispatches after it, with insert-and-dispatch methods on the outbox service for an effect with no business write: the outbox, a kit module, would open a transaction, where the kit opens none.
- A commit listener registered on `DatabaseService` at boot: it is a publish and subscribe mechanism, which this project does not use.
- The use case asking the outbox to dispatch after its transaction, with no ids or by its `tx`: a dispatch with no ids costs one more query in every flow, one by `tx` holds `tx` outside its callback, and a forgotten call leaves the row to the sweep.
- The use case enqueueing or dispatching the ids its transaction added: every `*InTx` method then returns outbox ids through every layer, and a dropped return or a forgotten call leaves the row to the sweep.
- A Prisma client extension in two layers: a second wrapper on every query and a client type derived twice.
- A Prisma client extension handing the callback a `Proxy` of `tx`: every access to `tx` passes a trap, and the method is typed by hand.
- The sweep alone: a one-time code, an email, and a session cache purge wait for the next sweep.
- One `createMany` per add: a transaction whose services add effects apart runs one insert per add, and two parallel adds of one key both insert, the second aborting the transaction on the unique index.
- A service `*InTx` returning its effects to the caller: every `*InTx` then carries effects up through every layer, and a dropped return loses the effect.
- Dropping only the post-commit re-read: the rows still cost one insert per add.
- The queue class writing the outbox row itself, on the caller's `tx`: every effect builder then becomes an `*InTx` write, and a fan-out of several effects is several inserts where one `addManyInTx` serves.
- The outbox enqueuing through BullMQ's queue token alone: the enqueue then happens outside the module that owns the job.
- A kit function taking the queue name and returning `<name>QueueClass` as the queue class's token: a function assembling a string where the queue name is already a constant.
- One token constant per queue: the outbox then needs a map from queue name to token, and the kit would know every feature.
