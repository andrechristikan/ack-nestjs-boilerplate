# Passwords and backup codes are argon2id from `node:crypto`

A password and a backup code are hashed with argon2id from the pinned Node.js's `node:crypto`, with no hashing dependency.

## Considered Options

- bcrypt: it truncates at 72 bytes and is not memory-hard.
- An argon2 package: the pinned Node.js ships argon2, so a native dependency adds nothing.
