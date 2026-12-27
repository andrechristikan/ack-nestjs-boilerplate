# A device holds one logged-in user

A login on a device another user is logged in to revokes that user's sessions on it.

## Considered Options

- Several accounts logged in on one device: a crashed or careless client would keep the earlier user's refresh token valid on a device another user now holds.
