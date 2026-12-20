# Social sign-in is a code exchange in the provider's guard

The client sends the provider's authorization code, and the provider's guard exchanges it, with PKCE required for GitHub and Google, before the body reaches the use case.

## Considered Options

- The client's ID token sent as a bearer: it binds the sign-in to the session only through the nonce, and it yields no provider token to revoke when the account is deleted.
- The exchange in the use case after body validation: it gives the providers a second shape and changes `execute`.
- A hashed nonce for Google in place of PKCE: PKCE already binds the code.
