# Queue names are a Prisma enum, and job names module enums

Queue names are one Prisma enum, whose names Prisma Client checks on every `Outbox` row, and each queue's jobs are one TypeScript enum in the owning module. The process enum is the queue's job list: lint refuses a processor that misses a member, a new job edits its module alone, and a release that adds a job leaves an older instance's sweep working. The costs: Prisma Client does not refuse an unknown job name, and one stored queue name outside the enum fails the whole read, so an older instance's sweep can fail during a release that adds a queue.

## Considered Options

- A TypeScript enum per module for queue names: a stored queue name then has its source outside the schema, and Prisma Client accepts a name no enum holds.
- One Prisma enum for every job: nothing pairs a job with its queue.
- A filter over the known queue names in the sweep's reads: more query for a state that lasts one release.
