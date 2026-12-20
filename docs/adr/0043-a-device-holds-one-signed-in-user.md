# A device holds one signed-in user

A login on a device another user is signed in to revokes that user's sessions on it.

## Considered Options

- Several accounts signed in on one device: a crashed or careless client would keep the earlier user's refresh token valid on a device another user now holds.
