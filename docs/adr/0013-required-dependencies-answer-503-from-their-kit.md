# MongoDB and the cache Redis are required, and an outage answers 503 from the kit owning the client

The application boots only with both dependencies reachable, and an outage answers 503 from the kit that owns the client, each kit owning one unavailable exception its clients share. `AppGeneralFilter` maps no dependency error, and the database kit raises its 503 with no catch in a repository read.

## Considered Options

- The cache falling back to the database and the rate limit to memory: Redis is a required dependency, and the fallback is a second path no outage exercises.
- A classifier over Redis errors: every Redis error means the required dependency failed.
- No rate limit while Redis is down: the API is unbounded for the whole outage.
- Mongo-based rate limiting: it costs one write per request on every route, landing while MongoDB already carries the uncached reads.
- Fail-open on a MongoDB outage: MongoDB is always on, so its outage answers an error, fast.
- Booting while Redis or MongoDB is down: the half-booted application answers errors until restarted.
- 500 for a MongoDB server-selection timeout: it is an outage the client can retry.
- The driver's default server-selection timeout: a request waits 30 seconds before it fails.
- Mapping a dependency error in `AppGeneralFilter`: the filter translates HTTP-level failures, and the kit owning the client knows its errors.
- Mapping only wrapped errors in the filter: a raw error and a wrapped one of the same failure would answer two ways.
- A catch in every repository read: a new read forgetting it answers 500, and reads and writes would answer two ways.
- Every database error no contract names answering 503: a bug answers "try again later", and clients retry a request that cannot pass.
- The P1001, P1002, P1008, P1017, and P2024 codes as the outage signal: a probe on Prisma 6.19.x raised none of them for an outage.
- One unavailable exception per client: the public and private disks share the `storage` kit, so two classes would carry two status codes and two messages for one answer.
- One application-wide unavailable exception: the response stops naming the dependency.
