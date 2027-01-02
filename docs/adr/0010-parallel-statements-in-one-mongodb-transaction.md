# Independent statements on one `tx` run in one `Promise.all`, reads apart from writes

Statements on one transaction that use no other statement's result run together, one `Promise.all` holding reads only or writes only. The choice runs against the MongoDB Node.js driver documentation, on the evidence of a probe.

## Considered Options

- Always in turn: the MongoDB Node.js driver documents no support for parallel operations in one transaction, but a rolled-back probe of 780 parallel transactions and 60 committed refreshes through `DatabaseService.withTransaction` on Prisma failed none.
- A read beside a write on one `tx`: a write follows its checks.
- Any read on `tx` bars its method: a read that only serves the method's own write validates nothing, and barring it puts independent writes back in turn.
