# One-time auth state is a database row, deleted or marked on use

The social nonce is a row deleted on use and spent at verification, and the MFA challenge is a row, one type for every purpose. A lost cache entry then changes only a speed, never an answer.

## Considered Options

- Redis state with a TTL: a flush or an eviction would change an answer, where a lost cache entry changes only a speed.
- Writing the nonce to both stores: two sources of truth have to be kept equal.
- A scheduled purge job: the delete on use and the sweep on issue leave no row for a job to purge.
- Spending it inside the login transaction: a login refused before the transaction leaves the token usable again.
- No nonce: the API cannot tell a sign-in it started from a code injected into another browser, so a login CSRF signs that browser in to the attacker's account.
- The challenge as Redis state read with `GETDEL`: a Redis read error turns into `MfaChallengeInvalidException`, the wrong answer.
- A challenge model per purpose: the token, the expiry, and the claim would be the same statements five times.
