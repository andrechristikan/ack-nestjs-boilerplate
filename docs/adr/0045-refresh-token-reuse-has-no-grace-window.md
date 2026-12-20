# A refresh retried with the old token is reuse

A refresh rotates its token, and a later request with the old token is reuse, which revokes the session, a retry of a lost response included.

## Considered Options

- A grace window in which the old token still answers: it adds rotation state for a rare lost response, and the refresh stays simple at the cost of one more sign-in.
- An idempotent refresh that returns the same new pair: the same added state for the same rare case.
