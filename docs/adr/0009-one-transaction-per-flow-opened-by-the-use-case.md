# One transaction per flow, opened by its use case, and an unbounded cascade paged by its job

A flow whose writes span more than one table or include an outbox row commits in one transaction its use case opens, across modules where it needs them, after its validation fails fast in one `Promise.all` before the transaction opens. A job is one flow in its processor use case and pages its unbounded part itself after its transaction, in chunked, idempotent commits. A failure then leaves no committed half, and the boundary stays at the action.

## Considered Options

- Two transactions where one suffices: a flow is one transaction, so a failure leaves no committed half.
- A service or a repository opening the transaction: the boundary then hides below the action, and a second caller nests it or splits the flow.
- A compensating write after commit: it exists only when Redis is written after commit, and Redis is not the authority.
- One transaction over every row of a large job: it outlives the transaction's lifetime.
- One request transaction over an unbounded cascade: it holds an unbounded number of writes.
- Chunks inside the request transaction: the transaction still holds every row.
- The outbox row left out of the boundary, added in a second commit: a crash between the two commits loses the row.
- A transaction for every write: ceremony on a one-table write with no outbox row, which needs no atomicity with anything.
- An `afterCommit` callback alone for a Redis or BullMQ update: nothing recovers it when the process dies after the commit, where the sweep recovers an outbox row.
- The guarded statement inside the transaction as the only check: the request opens a transaction, and may write, before it learns of a failure a read would have answered, and the answer is a guard's count where a named validation was owed.
- The read alone, with no guard on the statement: a change between the read and the write passes unchecked.
- Every gate first: the checks sit on one level, and the first to fail answers.
- A job queuing another module's job for its cascade (`softDeleteByWorkspace` on the `project` queue): one deletion is read across two processors.
- The account deletion queuing `softDelete` and a memberships job: a deleted account keeps live workspaces when a follow-up job fails (ADR-0039).
- Every project of a workspace in the one transaction: it is unbounded.
- A service method holding the entry and the cascade: it hides the sequence below the use case.
