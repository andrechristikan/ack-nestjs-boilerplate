---
title: Authentication
description: How a caller proves who they are, from the login methods and the password checks to the signed tokens, refresh rotation, logout, and the social login nonce.
---

# Authentication

The application identifies every logged-in caller by a token it issued at login. Turn to this page when you are changing a login flow or finding out why a token is rejected.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [Login methods](#login-methods)
- [Password checks](#password-checks)
- [Tokens and JWKS](#tokens-and-jwks)
- [Refresh rotation and jti](#refresh-rotation-and-jti)
- [Logout](#logout)
- [Social login and its nonce](#social-login-and-its-nonce)

## Related Documents

- [Session][ref-doc-concept-session]: the two stores behind the per-request check and what revokes a session
- [MFA][ref-doc-concept-mfa]: the second proof a login asks for
- [User][ref-doc-concept-user]: sign-up, password reset and history, and account status
- [Device][ref-doc-concept-device]: the device upsert that every login runs
- [API Key][ref-doc-concept-api-key]: the key that identifies the calling application
- [Authorization][ref-doc-concept-authorization]: what a logged-in caller may reach
- [Social Login Guide][ref-doc-guide-social-login]: configure GitHub and Google, and the client flow
- [Passkeys Guide][ref-doc-guide-passkeys]: register and use a passkey
- [Decorators and Guards Reference][ref-doc-reference-decorators-and-guards]: the JWT guards and the contexts they write
- [Token providers][ref-doc-dependencies-token-providers]: how an unreachable JWKS endpoint or provider answers
- [Configuration Reference][ref-doc-reference-configuration]: the `auth` and `session` keys
- [Status Codes Reference][ref-doc-reference-status-codes]: the code and message of each exception named here

## Overview

The diagram shows the three exchanges between a client and the API: login, a request verified against the JWKS endpoint, and a refresh.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant J as JWKS server
    participant DB as MongoDB

    C->>A: Log in with a password, a passkey,<br/>or a social authorization code
    A->>DB: Check the credential and write the session row
    A-->>C: Access token and refresh token
    C->>A: Request with the access token
    A->>J: Fetch the public keys<br/>of the token kind, cached
    J-->>A: Public keys
    A->>A: Verify signature, audience,<br/>issuer, and expiry, then check the session
    A-->>C: Response
    C->>A: Refresh with the refresh token
    A->>DB: Rotate the jti of the session row
    A-->>C: New access token and new refresh token
```

- A login ends in one of two outcomes: a session with a token pair, or an MFA challenge the client answers before the session exists.
- The `auth` module owns the tokens, the guards, the social verification, and the password policy. The `user` module owns the login use cases, and the `session`, `mfa`, and `device` modules own what a login writes.
- The two tokens are ES256 and ES512 JWTs. Every access token is checked against a session on every request, so a revoked session stops working before its token expires.
- An API key identifies the calling application and is separate from the logged-in user: [API Key][ref-doc-concept-api-key].

## Login methods

Each method has its own route and its own seeded feature flag. A disabled flag answers `FeatureFlagDisabledException` (404, `50601`) before any credential is read. `loginWithPasskey` gates both passkey calls. The nonce route and the MFA verify call carry no login flag.

- Credential: flag `loginWithCredential`. The caller sends an email and a password.
- Passkey: flag `loginWithPasskey`. The caller sends a WebAuthn assertion.
- GitHub: flag `loginWithGithub`. The caller sends a GitHub authorization code with its PKCE verifier and a nonce.
- Google: flag `loginWithGoogle`. The caller sends a Google authorization code with its PKCE verifier and a nonce.

The credential route, the second passkey call, and the two social routes also take the request's device (a fingerprint, a platform, an optional name and push token) and the client kind (`website` or `mobile`).

Credential login (`UserLoginCredentialUseCase`) gives one answer, `UserCredentialInvalidException` (401, `51025`), for an unknown email, an account whose status is not `active`, an account with no password, a wrong password, the failure that locks the account, and a locked account with the right or the wrong password. Each of those refusals costs one Argon2id hash, so the hashing work does not depend on whether an account holds the email. The checks run in a fixed order:

1. For an unknown email, an account that is not active, and an account with no password, the given password is hashed once, the hash is dropped, and the request answers `51025`.
2. For any other account, the password is compared with its Argon2id hash, whether or not a lock is running. The compare is the one hash of the request.
3. A wrong password on an account that is not locked is counted in a transaction of its own that also writes the `userLoginFailed` entry. The count commits before the request throws `51025`, so the failed attempt survives the failure. The failure that reaches the budget also locks the credential login in that transaction, and the `loginLocked` email tells the owner about the lock and when it ends ([Status and lockout][ref-doc-concept-user-lockout]).
4. A locked account answers `51025` whether the password matches or not, and nothing is counted, recorded, or sent.
5. An unverified email sends a verification email when the account is outside its resend window, then answers `UserEmailNotVerifiedException` (403, `51015`) whether or not it sent one.
6. An expired password answers `UserPasswordExpiredException` (403, `51010`). Only a temporary password an admin issued expires: [Password, reset, and history][ref-doc-concept-user-password].

Only a password that matches on an account that is not locked reaches the `51015` and `51010` checks. A login never answers `UserPasswordAttemptMaxException` (403, `51011`), which belongs to a reauthentication.

The budget and the lock duration are the `passwordMaxAttempts` and `passwordLockDurationInMinutes` metadata of the `loginWithCredential` flag. A matching password on an account that is not locked resets the counter and the lock in the transaction that issues the session, the MFA challenge, or the verification email. A matching password that ends in `51010`, or in `51015` with no email sent, resets nothing. The lock touches no status, session, or device.

Passkey login (`UserLoginWithPasskeyUseCase`) is two calls:

1. The first call is public. It creates an `MfaChallenge` row with the purpose `passwordless` and no user, and answers the `challengeToken` with the WebAuthn request options. The challenge has no user because the passkey is a discoverable credential (a resident key is required): the assertion names the credential id, and the credential names the user.
2. The second call sends the challenge token and the assertion. The use case finds the passkey by the credential id the assertion names, loads its user, and checks that the account is active and verified.

The second call ends in one of these ways:

- An unknown credential id answers `MfaPasskeyInvalidException` (401, `52610`) and counts nothing.
- An account that is not active answers `51025`. An unverified account answers `51015` and is sent no email.
- A mismatch counts on the MFA budget of the credential's user. A running MFA lock answers `MfaAttemptMaxException` (403, `52603`) before the compare.
- A match claims the challenge and creates the session in one transaction, with `loginWith` set to `passkey`. No further factor is asked.

Passkey enrollment is an MFA feature: [Passkeys][ref-doc-concept-mfa-passkeys]. The `loginWithPasskey` flag alone gates the login, and the `mfa` flag alone gates registration.

After the first factor, a login outcome has one of two shapes. Both carry `lastWorkspaceId` and `lastWorkspaceChangedAt`:

- `lastWorkspaceId` is the user's last workspace while that workspace is live and the user is a member of it. Otherwise it is the user's personal workspace, and `null` only when neither exists (`WorkspaceMemberService.resolveLastWorkspaceId`).
- `lastWorkspaceChangedAt` is the stored time the user's last workspace changed.

Each shape adds its own fields:

- A token outcome (`isMfaRequired: false`) carries `tokens`.
- An MFA outcome (`isMfaRequired: true`) carries `mfa`: the `challengeToken`, its lifetime in `expiresInMs`, the `methods` the user can answer with, and the WebAuthn options when a passkey is one of them. The session starts when the verify call succeeds: [Challenge at login][ref-doc-concept-mfa-challenge].

A session starts in the login's one transaction. The use case upserts the device and the user's ownership of it, then `UserAuthService.createTokenAndSessionInTx`, shared by every login, runs these steps:

1. The user's earlier unrevoked sessions on that ownership are revoked, unless the ownership is new.
2. Every unrevoked session of another user on the same device is revoked ([One logged-in user per device][ref-doc-concept-device-one-user]).
3. The session row is written with `expiredAt` set to the login time plus the refresh token lifetime, and the last login is stamped unless the caller already stamped it.
4. The login activity entry is added, and a `newDeviceLogin` notification when the ownership is new.

The token pair is signed after those writes, so the `deviceOwnershipId` claim is the id the transaction stored. Each revoke adds a purge row to the same transaction ([Lifecycle and revocation][ref-doc-concept-session-lifecycle]).

## Password checks

A password enters the system at sign-up, a change, and a reset. `AuthPasswordService` checks and hashes it.

- The request schema accepts 8 to 64 characters of any composition.
- `assertAllowed` rejects a password that contains a context word with `AuthPasswordContextWordException` (400, `50807`). The context words are the application name, the part of the email before `@`, the username, and the name, each split on every run of non-alphanumeric characters. A word counts when it has at least `auth.password.contextWordMinLength` characters, and the match ignores case.
- It then rejects a password found in the `CommonPassword` collection with `AuthPasswordCommonException` (400, `50808`). The lookup lowercases the password, and the collection is seeded ([Seeded rows][ref-doc-reference-database-seeded]).
- An admin-generated password skips both checks.
- Hashing is Argon2id (`HelperHashService.argon2Hash`). The hash is the only stored form. The history, the temporary password, and the reset flows are in [Password, reset, and history][ref-doc-concept-user-password].

## Tokens and JWKS

- The access token is an ES256 JWT valid for one hour (`auth.jwt.accessToken.expiresInSeconds`). The refresh token is an ES512 JWT valid for 30 days (`auth.jwt.refreshToken.expiresInSeconds`).
- `AuthJwtService` signs both with the private keys from the environment and stamps the `kid`, the audience, the issuer, the user id as `sub`, and the session `jti` into each.
- The client sends a token as `authorization: Bearer <token>`. A login response reports `Bearer` as its `tokenType` and the access token lifetime in seconds as `expiresInSeconds`.
- The access payload carries `userId`, `roleId`, `username`, `sessionId`, `deviceOwnershipId`, `loginAt`, `loginFrom`, and `loginWith`; the user id is also the `sub` claim. The refresh payload carries the same fields without `roleId` and `username`.
- The boot fails on an unset or empty private key at the environment validation (`AppEnvSchema`). `AuthJwtService` then builds its keys: a blank key throws `AuthJwtConfigMissingException`, and a value that is not a base64 PKCS#8 DER key throws `AuthJwtConfigInvalidException`. Neither has a status code of its own.
- `jti` is a random 32-character string drawn for every issue. The session row and the login entry hold only its SHA-256 digest ([Cryptography used][ref-doc-concept-security-crypto]).

`pnpm generate:secret` writes `keys/access-jwks.json` and `keys/refresh-jwks.json`, and the Compose JWKS server (`ci/jwks-server/`) serves them ([3. Generate keys and .env][ref-doc-installation-keys]).

The Passport strategies verify a signature against the JWKS endpoint of the token kind (`auth.jwt.accessToken.jwksUri`, `auth.jwt.refreshToken.jwksUri`), and they enforce the audience, the issuer, the expiry, and `nbf`:

- Each strategy caches the keys for `auth.jwks.cacheMaxAgeInMs` and fetches at most `auth.jwks.requestsPerMinute` times per minute.
- A token the strategy cannot verify, or one with no `sub`, `sessionId`, or `jti`, answers `AuthJwtAccessTokenInvalidException` (401, `50800`) or `AuthJwtRefreshTokenInvalidException` (401, `50801`).
- An unreachable JWKS endpoint answers `AuthProviderUnavailableException` (503, `50805`). `AuthService` recognizes a JWKS client error, a failed Google certificate fetch, and the network error codes `ECONNREFUSED`, `ECONNRESET`, `ENOTFOUND`, `ETIMEDOUT`, `EAI_AGAIN`, `EHOSTUNREACH`, and `ENETUNREACH`.
- The access strategy then asks the session whether the token's jti digest is live. A session that is not live, or one whose digest still differs after the entry is reloaded once, answers `SessionRevokedException` (401, `50401`), and a Redis failure answers 503 ([Per-request check][ref-doc-concept-session-check]).

`AuthJwtAccessGuard` and `AuthJwtRefreshGuard` write the logged-in context of the request, `userId`, `sessionId`, `deviceOwnershipId`, and `loginWith`, to the request store. They write the acting user id there too, which the logger, the audit stamps, the per-user throttle, and the feature-flag rollout read, and they set the Sentry user. The refresh context also holds the raw refresh token: [Request store][ref-doc-reference-decorators-store].

`@AuthJwtAccessProtected()` and `@AuthJwtRefreshProtected()` mount the guards, and `@AuthJwtAccessContext()` and `@AuthJwtRefreshContext()` hand the context to a handler. A context read on a route that mounts no matching guard throws `RequestContextMissingException` (500, `50304`).

`AuthJwtAccessGuard.handleRequest` in `src/modules/auth/guards/jwt/auth.jwt.access.guard.ts` shows the context, the acting user id, and the Sentry user written after the payload passes:

```typescript
    override handleRequest<T = IAuthJwtAccessContext>(
        err: Error | null,
        user: IAuthJwtAccessTokenPayload | false,
        info: Error | string | undefined
    ): T {
        const payload = this.authService.validateJwtAccessGuard(
            err,
            user === false ? null : user,
            info instanceof Error ? info : null
        );

        const authContext: IAuthJwtAccessContext = {
            userId: payload.userId,
            sessionId: payload.sessionId,
            deviceOwnershipId: payload.deviceOwnershipId,
            loginWith: payload.loginWith,
        };
        this.requestStoreService.set<IAuthJwtAccessContext>(
            AuthJwtAccessContextStoreKey,
            authContext
        );
        this.requestStoreService.set<string>(
            RequestActorStoreKey,
            authContext.userId
        );
        this.sentryService.setUser(authContext.userId);
```

## Refresh rotation and jti

A refresh swaps the token pair under a new `jti` and keeps the session. `AuthJwtRefreshGuard` verifies the refresh token and reads no session, so the rotation in `UserRefreshUseCase` is the only session check of a refresh.

1. The use case reads the session row. A row that is revoked, past its `expiredAt`, idle past `session.idleTimeoutInMs`, or holding another digest means the token was replayed. The use case revokes the session when it is unrevoked and inside its expiry and idle bounds, adds the purge row and the `userSessionRevoked` entry, and answers `SessionRevokedException` (401, `50401`).
2. A live session gets a new pair under a fresh `jti`. The new refresh token expires when the presented one would, so a refresh never extends the session. A refresh token with no `jti` or `exp` answers `50801` before anything is signed.
3. One transaction rotates the digest with a guarded write that matches only the old digest on a live row, stamps `lastActiveAt` on the session, the ownership, and the device, stamps `lastLoginAt` and the other `last*` columns of the user (the `loginAt` claim keeps the original login time), and adds the `userTokenRefreshed` entry.
4. A rotation that matches no row, because a concurrent refresh rotated first, answers `50401` and revokes nothing. Both racing requests presented the current token, so neither is a replay.
5. The rotation writes no cache entry. The first request with the new access token reloads the entry, and the old access token passes only while the entry still holds the old digest.

A client that retries a lost response with the old refresh token presents a replayed token, so the session is revoked. The client logs in again.

## Logout

`UserLogoutUseCase` revokes the current session only. The other sessions of the user stay live.

1. One transaction revokes the session named by the access token, clears the push token of the caller's live device ownership, and adds the `userLoggedOut` entry. The revoke adds the purge row.
2. A session that is already revoked answers `SessionNotFoundException` (404, `50400`), and nothing changes. That answer is reachable only before the purge job runs, while the revoked session's entry still passes (a second logout).
3. A device ownership that is missing, revoked, or another user's clears no token and logs a warning. The revoke still commits.
4. The purge job deletes the login entry after the commit, and the access token stops passing when it runs or when the entry TTL ends, whichever comes first.

## Social login and its nonce

GitHub and Google login is an OAuth authorization-code exchange that the API completes itself. The provider redirects the user to the frontend's `redirectUri`, never to the API, so the API serves no callback route. The frontend posts the `code` it received, the `redirectUri`, the PKCE `codeVerifier`, the `nonce`, and the sign-up fields to the provider's login route, and the answer is tokens or an MFA challenge. The API does the exchange itself so the client secret stays on the API and the identity comes from the provider's own answer, never from a claim the client makes.

- `AuthSocialService.createNonce` draws a nonce of `auth.social.nonce.length` characters, stores only its SHA-256 hash with an expiry of `auth.social.nonce.expiresInMs`, and answers the plain nonce once. The same call deletes the expired rows, and no job purges them. The client sends the nonce to the provider's authorize page: GitHub carries it as the OAuth `state`, Google as the `nonce`.
- The guard (`AuthSocialGithubGuard`, `AuthSocialGoogleGuard`) picks `code`, `redirectUri`, `codeVerifier`, and `nonce` from the body and parses them with the provider's request schema. A missing or malformed field answers `AuthSocialGithubRequiredException` (401, `50810`) or `AuthSocialGoogleRequiredException` (401, `50802`) before any provider call. The verifier is 43 to 128 characters of `A-Z`, `a-z`, `0-9`, `-`, `.`, `_`, and `~`.
- Each provider is one adapter service in the auth module (`AuthSocialGithubService`, `AuthSocialGoogleService`) behind a typed map in `AuthSocialService`. Both adapters verify the code and revoke a grant, and both return the same shape: the subject, the email, whether it is verified, the provider token, and the client id the token was issued to.
- A provider with no client id and client secret answers 501 before any call that sends its credentials (`AuthSocialGoogleNotConfiguredException`, `50804`; `AuthSocialGithubNotConfiguredException`, `50812`).
- A network error, a timeout, a provider 5xx, or a provider rate limit answers `AuthProviderUnavailableException` (503, `50805`). Every provider call is bounded by `auth.social.timeoutInMs`, refuses a redirect, and is not retried. That includes the fetch of Google's certificates by `google-auth-library`, so a failed fetch ends after one request with `AuthProviderUnavailableException`.
- A bad, expired, or reused code, a `redirectUri` the provider rejects, or a refused identity answers `AuthSocialGithubInvalidException` (401, `50811`) or `AuthSocialGoogleInvalidException` (401, `50803`). A provider error the API does not list, such as a wrong client id or client secret, and an unparsable provider body answer 500 through `AppUnknownException`, which is logged.

The client sends an S256 `code_challenge` to the provider's authorize page and the `codeVerifier` to the login route, so the provider accepts the code only with the verifier of the client that started the flow. Each adapter then exchanges the code:

- GitHub: the adapter posts the code and the verifier to the GitHub token endpoint with the client id and secret, then reads the user id from `GET /user` and the email from `GET /user/emails`. The subject is the GitHub user id, and the email is the primary one, which must be verified. An account with no primary verified email answers `AuthSocialGithubEmailUnverifiedException` (401, `50813`). It serves github.com only.
- Google: the adapter posts the code, the verifier, and the client secret to Google's token endpoint, verifies the returned `id_token` with `OAuth2Client.verifyIdToken` and the Google client id as the audience, and needs a `sub`, an email, and a verified email. The token's `nonce` claim is matched against the body's nonce, and a mismatch answers `AuthSocialNonceInvalidException` (401, `50809`).

The nonce is spent after the provider accepts the code:

- `AuthService` deletes the nonce row after the adapter's `verify` resolves, with one `deleteMany` on the hash with a live expiry, so one of two concurrent requests wins. A forged code cannot burn a client's nonce, and a login that fails later still spent it.
- An unknown, expired, or used nonce answers `AuthSocialNonceInvalidException` (401, `50809`). The nonce route is public, so the row binds a nonce to no browser or provider; it makes each nonce single-use and short-lived. The login CSRF defense sits at the client: it compares the returned `state` to the value it sent (GitHub's `state` is the nonce), and Google's `id_token` carries the `nonce` claim that the adapter matches to the body.
- The guard writes the verified `email`, `emailVerified`, `subject`, the provider token, and its client id to the request store.

The provider token is stored for revocation:

- `UserSocial` keeps the provider's longest-lived revocable token (Google: the refresh token, GitHub: the access token) encrypted so a database read alone yields no live provider token. The key derives from `APP_ENCRYPTION_SECRET` and a purpose fixed for social tokens, and the user id is bound as authenticated data, so a sealed token decrypts only for that purpose and that user. It sits beside the client id it was issued to. A response never carries it, and the linked-provider list shows only `id`, `provider`, `createdAt`, and `updatedAt`.
- A login on a linked account overwrites the stored token when the provider returned one, and revokes nothing, because a provider revoke ends the whole grant (Google's revoke ends every token of the grant, and GitHub's grant delete does the same), so revoking the old token would end the one just stored. Google returns a refresh token on the first authorization only, so a later Google login keeps the stored one.
- A token the exchange returned for a login that is then refused is discarded: no `UserSocial` write and no revoke.
- Self-deletion revokes the grant because the account is gone. It removes the links and adds one `revokeSocialToken` job per stored token to the `user` queue, in the deletion transaction ([Self-deletion and purge][ref-doc-concept-user-delete]). The job decrypts the token and revokes the grant: GitHub `DELETE /applications/{clientId}/grant`, Google `oauth2.googleapis.com/revoke`. An answer that says the grant is already gone completes the job (GitHub 404 or 422, Google 400), and a provider outage fails the job for a retry while the deletion stands. With GitHub unset by then, the job ends without a retry, because the grant delete needs the client credentials. Google's revoke posts the token alone, so it runs with the provider unset.
- Logout and every other session revoke leave the provider grant alone.

`UserLoginWithSocialUseCase` resolves the user from that context:

1. A `UserSocial` row for the provider and the `subject` names the user. Only an active user logs in: any other status answers `UserInactiveForbiddenException` (403, `51007`).
2. With no link, the provider-verified email finds the account. An account found by email passes the same active-only check, and any other status answers `51007`. An account that already has a link for this provider with another subject answers the provider's invalid exception (401).
3. With no account, the `signUpAllowed` metadata of the provider's flag decides. When it is true the request creates the user, its personal workspace, its term-policy acceptances, and the link in one transaction, which also accepts the invite of an `inviteToken` and makes the inviting workspace the last one ([Sign-up and personal workspace][ref-doc-concept-user-sign-up]). When it is false the login answers `UserNotFoundException` (404, `51000`).
4. An unverified credential account that the email matches is marked verified in the login transaction and its password is cleared, which leaves the email owner as the only credential holder.
5. The login transaction writes the link when the subject was new.

The flow then joins the shared login path: an MFA challenge when the user has a factor, otherwise a session ([Login methods](#login-methods)). A social login never answers `UserEmailNotVerifiedException`, and `UserGuard` skips the password expiry check on a token whose `loginWith` is not `credential`. The guard checks expiry because an admin-issued temporary password that expires mid-session stops the session's next credential request.

<!-- REFERENCES -->

[ref-doc-concept-session]: session.md
[ref-doc-concept-security-crypto]: security.md#cryptography-used
[ref-doc-installation-keys]: ../getting-started/installation.md#3-generate-keys-and-env
[ref-doc-concept-session-lifecycle]: session.md#lifecycle-and-revocation
[ref-doc-concept-session-check]: session.md#per-request-check
[ref-doc-concept-mfa]: mfa.md
[ref-doc-concept-mfa-passkeys]: mfa.md#passkeys
[ref-doc-concept-mfa-challenge]: mfa.md#challenge-at-login
[ref-doc-concept-user]: user.md
[ref-doc-concept-user-password]: user.md#password-reset-and-history
[ref-doc-concept-user-lockout]: user.md#status-and-lockout
[ref-doc-concept-user-sign-up]: user.md#sign-up-and-personal-workspace
[ref-doc-concept-user-delete]: user.md#self-deletion-and-purge
[ref-doc-concept-device]: device.md
[ref-doc-concept-device-one-user]: device.md#one-logged-in-user-per-device
[ref-doc-concept-api-key]: api-key.md
[ref-doc-concept-authorization]: authorization.md
[ref-doc-guide-social-login]: ../guides/social-login.md
[ref-doc-guide-passkeys]: ../guides/passkeys.md
[ref-doc-reference-decorators-and-guards]: ../reference/decorators-and-guards.md
[ref-doc-reference-decorators-store]: ../reference/decorators-and-guards.md#request-store
[ref-doc-dependencies-token-providers]: dependencies.md#token-providers
[ref-doc-reference-configuration]: ../reference/configuration.md
[ref-doc-reference-status-codes]: ../reference/status-codes.md
[ref-doc-reference-database-seeded]: ../reference/database.md#seeded-rows
