# Each module purges its own expired rows with a daily job on its own queue

Each module hard-deletes its own expired rows through a daily `purgeExpired` job on its own queue.

## Considered Options

- One daily job in the `user` module calling every module's purge: a module's retention runs from another module's use case and queue.
- A TTL index created outside Prisma: it lives outside the schema file the no-migration design depends on.
- Delete on issue or on consume: a row nobody issues after stays for good.
- Soft delete with the unique values rewritten to `deleted.<id>`: the password hashes, IP addresses, user agents, and locations stay forever, which ASVS V14.1.2 and GDPR storage limitation refuse, and the unique values are random, so none is ever reused.
- Scrubbing the sensitive columns and keeping the row: every live read filters `deletedAt`, the collections keep growing, and `ActivityLog` already records when each row was created, changed, or revoked.

<!-- cspell:words ASVS -->
