# The provider token is stored sealed, a login that overwrites it revokes nothing, and self-deletion revokes the grant

The provider token is stored sealed on `UserSocial`; a login that overwrites it revokes nothing, self-deletion revokes the grant, and a refused login's token is neither stored nor revoked.

## Considered Options

- Storing no token and asking for a login with every linked provider at deletion: the deletion then waits on one more provider login per link, which the user can abandon with the grant left in place.
- Revoking on logout or any session revoke: the next login shows the consent page again, and the revoke cuts the grant other devices still use.
- `prompt=consent` on every Google login: every login shows the consent page, and each returns a new refresh token against Google's cap of 100 per account per client.
- Revoking the overwritten token: revoking one Google refresh token ends the user's whole grant for the client, the new token included.
- Revoking the overwritten token for GitHub alone, which documents a single-token revoke: the one revoke job then takes two shapes, one per provider.
- Keeping the first token and discarding the new one: after the user removes the app at the provider and consents again, the stored token is dead, so the self-deletion's revoke misses the live grant.
- Revoking a refused login's token: every failed login gains an outbox write for a token that never left the API's memory and that each provider's token cap bounds (GitHub ten per user, app, and scope; Google 100 per account and client).
