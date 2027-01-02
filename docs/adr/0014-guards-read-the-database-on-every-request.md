# Guards read the database on every request

The guards read the user, its role, a membership, and the published term policies from MongoDB on every request, with no cache in front of them.

## Considered Options

- Caching the role: every role and policy write carries an invalidation effect, and the guard runs a cache read beside the user read.
- Caching the user: every user write (status, role, password, profile, MFA) would need an invalidation, and a missed one delays a block.
- A cache in front of the workspace and project membership guards: a removed member would pass until the invalidation job ran, and the invalidation would span every membership flow.
- A `none` relation filter on the acceptances: its `$lookup` may scan every acceptance of a policy.
- A cache of the published policies: a key, an effect, and an invalidation job for one small indexed read.
