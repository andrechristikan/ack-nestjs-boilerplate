# Login and sign-up answer alike whether or not an account exists

A locked account that answers 403 and a sign-up that answers 409 each show a stranger that an email holds an account. OWASP ASVS 5.0 requirement 6.3.8, a level 3 control, covers this over messages, HTTP status, and response time, registration included, and it is taken alone above the level 2 reference (ADR-0032), for the answers of the login and the sign-up. What still differs is accepted: the time of a database write, and a second request after a sign-up (a login with the same password, a sign-up with the same username), since that sign-up sends the address an email.

## Considered Options

- A distinct answer for a locked account and for a taken email: only an email that holds an account can get either one.
- The login alone: the same stranger learns it from sign-up.
- Failures counted per typed email, known or not, so that a locked account keeps its own answer: the counter and the lock sit on the user row, so an email no account holds would need a counter of its own.
- A fixed minimum time for every answer: it hides the difference only while the work ends inside the minimum.
- A verification link to an unverified account: the address owner, who has just signed up, clicks it and activates an account that holds the password of whoever signed up first.
- The reset-password email in place of a dedicated one: nobody asked for a reset, so its text misleads; it voids a reset link sent before it; and it is not sent while forgot-password is switched off.

<!-- cspell:words ASVS -->
