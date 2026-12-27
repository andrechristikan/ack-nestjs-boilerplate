# A session cache sits in front of the session row, cleared through the purge row

Every JWT request is checked against its revocable session row through a session cache, and a revoke clears the cache through its purge outbox row.

## Considered Options

- No session cache: the database would take every JWT request.
- The raw jti stored: a value only compared is stored as its SHA-256 hash.
- A `cache.invalidate` row per refresh: one more row and job per refresh for what the mismatch reload already does.
