# MongoDB is the only authority, and Redis a cache invalidated by a job

MongoDB holds every fact, and Redis holds cache entries, each with a TTL. A write that changes or deletes a cached row invalidates the entry through a job after its commit.

## Considered Options

- Redis as the session authority: a Redis error after a login or refresh commit revokes the committed session or signs the user out.
- Write-through as the consistency mechanism: a failed write-through leaves old data, while a failed delete leaves it only until the TTL.
- A synchronous delete that fails the request: a failed delete after commit fails a request whose write already committed.
