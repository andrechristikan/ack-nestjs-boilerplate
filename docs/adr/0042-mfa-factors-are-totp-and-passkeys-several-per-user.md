# Several MFA factors enrolled, one picked per challenge

A user enrolls several factors, TOTP and passkeys, and picks one per challenge; SMS is no MFA factor, and the email code is no MFA method.

## Considered Options

- Exactly one active factor: adding a passkey would turn TOTP off, and a lost device would leave only the backup codes.
- An SMS code on a verified number: a text message is open to SIM swap and interception, and no provider is chosen.
- Email as an MFA method in login and re-authentication: NIST SP 800-63B-4 §3.1.3.1 bars email for out-of-band authentication, and for a Google account the inbox is the same account the first factor proved.
