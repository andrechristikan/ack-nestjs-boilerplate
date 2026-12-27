# The cache and BullMQ run on separate Redis instances

The cache runs on one Redis instance (`REDIS_CACHE_URL`) and BullMQ on another (`REDIS_QUEUE_URL`), each with its own eviction policy.

## Considered Options

- One instance with `noeviction`: the cache has no memory bound and takes the queues down with it.
- One instance with `allkeys-lru`: an evicted key corrupts a queue.
