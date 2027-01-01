---
title: MFA
description: How TOTP, passkeys, and backup codes add a second proof to a login and to sensitive actions, how failed attempts lock a factor, and how an admin resets it.
---

# MFA

This page explains multi-factor authentication, for a developer who changes a factor, a challenge, or a reauthentication flow.

## Table of Contents

- [Related Documents](#related-documents)
- [Overview](#overview)
- [TOTP](#totp)
- [Passkeys](#passkeys)
- [Challenge at login](#challenge-at-login)
- [Reauthentication](#reauthentication)
- [Backup codes](#backup-codes)
- [Attempts and lockout](#attempts-and-lockout)
- [Admin reset](#admin-reset)

## Related Documents

- [Authentication][ref-doc-concept-authentication]: the first factor that precedes a challenge and the session a verified challenge creates
- [Session][ref-doc-concept-session]: the sessions that disabling a factor, deleting a passkey, and an admin reset revoke
- [User][ref-doc-concept-user]: the password lock that runs beside the MFA budget and the flows that reauthenticate
- [Passkeys Guide][ref-doc-guide-passkeys]: the local relying party setup behind the RP id and origins that passkey registration checks
- [Feature Flag][ref-doc-feature-flag]: the `mfa` and `loginWithPasskey` flags and the metadata keys that switch factors and set the attempt budget
- [Configuration Reference][ref-doc-reference-configuration-mfa]: the values of the `mfa` keys named here
- [Production][ref-doc-production-variables]: the two files a mobile client needs from the RP id domain
- [Status Codes Reference][ref-doc-reference-status-codes-mfa]: the code and message of each exception named here

## Overview

The diagram shows a login that stops at an MFA challenge and a sensitive action that needs a fresh proof.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant DB as MongoDB

    C->>A: First factor: password<br/>or social authorization code
    A->>DB: Create the MfaChallenge row
    A-->>C: challengeToken and the methods<br/>the user can answer with
    C->>A: Verify with a TOTP code,<br/>a passkey assertion, or a backup code
    A->>DB: One transaction: claim the challenge,<br/>complete the check, create the session
    A-->>C: Access token and refresh token
    C->>A: Sensitive action with a fresh proof:<br/>password plus one MFA method,<br/>or the email code while MFA is off
    A->>DB: One transaction: complete the proof, run the action
    A-->>C: Response
```

- Two factors exist: TOTP, one per user, and passkeys, up to the `passkeyMaxPerUser` metadata of the `mfa` flag. A biometric such as Face ID or a fingerprint is a passkey. SMS is not a factor.
- MFA is opt-in per user. A factor is effective when the user enrolled it and the `mfa` flag allows it (`totpAllowed`, `passkeyAllowed`), and MFA is on while one is effective. A user may enroll both and picks one per challenge.
- Backup codes recover either factor. Every user has one `Mfa` row, created with the user: the attempt counter, the lock, and the backup codes.
- The request schemas trim surrounding spaces from a typed TOTP code, email code, or backup code.
- The `mfa` module owns the factors, the challenge, and the attempt budget. The use cases of the `user` module call it for login, password reset, and reauthentication, and those of the `session` and `device` modules for reauthentication.
- Enrolling a factor (TOTP setup and enable, passkey registration options and register) needs a password on the account (`UserPasswordNotSetException`, 400, `51033`), so MFA on always means a password is set. A social account sets its first password through change password ([Change password][ref-doc-concept-user-password]) or through forgot and reset ([Forgot and reset][ref-doc-concept-user-forgot]).
- Each factor change (TOTP enabled or disabled, passkey registered or deleted, backup codes regenerated) adds the mandatory `changeMfa` notification beside its activity entry in the action's transaction. It goes by email and push and is recorded in-app, and the owner cannot mute it. The push reaches the devices that hold a live session when the job resolves the recipient, so after a disable or a delete, which revoke the other sessions in the same transaction, it reaches the caller's device alone.
- Every `/shared/mfa/*` route carries `@FeatureFlagProtected(EnumFeatureFlagKey.mfa)`, and enrolling a factor also needs its `...Allowed` metadata. The login verify route carries no flag, and with the flag off a pending challenge answers `MfaNotEnabledException` at step 2 of the verify call.

## TOTP

`MfaTotp` holds one row per user. `secret` is the confirmed authenticator and `pendingSecret` is a setup that is not confirmed yet.

1. Setup needs a password on the account and no reauthentication, because a pending secret turns nothing on. It draws a secret of `mfa.totp.secretLength` random bytes, encodes it as base32, stores it encrypted as `pendingSecret`, and answers the secret with an `otpauth` URL for the authenticator app. Setup is refused while a confirmed secret exists (`MfaTotpAlreadyEnabledException`, 400, `52606`).
2. Enable needs a password on the account and a reauthentication ([Reauthentication](#reauthentication)). It also takes the code from the new authenticator app and checks it against `pendingSecret`. A user who never ran setup answers `MfaTotpSetupRequiredException` (400, `52608`). A wrong code counts on the MFA budget ([Attempts and lockout](#attempts-and-lockout)).
3. A matching code moves `pendingSecret` into `secret`, resets the attempt budget, and applies the backup-code rule below.
4. Disable needs a confirmed TOTP (`MfaTotpNotEnabledException`, 400, `52607`, checked before any proof) and a reauthentication. It deletes the row, revokes every session but the caller's, and empties the backup codes when TOTP was the last factor.

Enrolling a factor while the user holds no backup codes (the first factor, or after every code is spent) writes a fresh set and answers it once. Enrolling while codes remain keeps them.

The code check:

- The algorithm is SHA-1 with `mfa.totp.digits` digits and a `mfa.totp.periodInSeconds` step. `mfa.totp.window` (1) is backward only: codes up to that many steps earlier are accepted, and a future step's code is not.
- `MfaTotp.lastUsedStep` accepts each step once, so a replayed code is refused at completion with `MfaInvalidException` (401, `52600`) and counts no attempt, because the completion transaction aborts.
- The issuer shown in the authenticator app is `MFA_TOTP_ISSUER`.

The secret is stored encrypted with AES-256-GCM, keyed by `MFA_TOTP_ENCRYPTION_SECRET` (48 random bytes as 64 base64url characters, a root secret separate from `APP_ENCRYPTION_SECRET`) with the user id as authenticated data, so a secret copied onto another row does not decrypt. A secret that fails to decrypt answers `MfaTotpSecretUnavailableException` (409, `52609`) and is reported to Sentry as an operator fault. A root has no rotation path: replacing it invalidates every stored secret.

## Passkeys

A passkey is a WebAuthn credential, handled by `@simplewebauthn/server` with user verification required, so one passkey combines possession with a biometric or PIN, which is why it logs a user in alone. A resident key is required because the passwordless login options name no credential, and the attestation conveyance is `none`. The relying party is `MFA_PASSKEY_RP_ID`, named by `APP_NAME`.

Registration is two calls:

1. The first call needs a password on the account. It answers the creation options and a `challengeToken`, an `MfaChallenge` row of purpose `registration` that expires after `mfa.challengeExpiresInMs` like every challenge. The options exclude the credentials the user already holds.
2. The second call needs a password on the account and a reauthentication. It sends the challenge token, a name, and the credential the authenticator made. The service checks the limit, verifies the registration response (origin, challenge, RP id, user verification), and refuses a credential id that is already registered. It stores the credential id, the public key as base64url, the counter, the transports, the device type, and whether it is backed up. The public key is not a secret and is stored plain.
3. A list that holds `passkeyMaxPerUser` passkeys answers `MfaPasskeyLimitException` (400, `52611`). A known credential id answers `MfaPasskeyAlreadyRegisteredException` (409, `52612`). A response that fails verification, or an origin outside the list, answers `MfaPasskeyInvalidException` (401, `52610`).
4. The backup-code rule above applies: the first factor of a user writes the codes and answers them once.

The origin of an attestation or an assertion is read from its `clientDataJSON` and matched against `MFA_PASSKEY_ORIGINS`: an exact origin, `https://*.<domain>` for a name under the RP id, `android:apk-key-hash:<hash>`, or `*`, accepted outside production only, which admits any origin. The matched origin is passed to the library as the expected origin. `AppEnvSchema` refuses any other shape at boot, and a `*` entry in production. The shapes: [Configuration Reference][ref-doc-reference-configuration-triggers].

An assertion passes only when its counter rose above the stored one: a counter that did not rise marks a cloned authenticator, so the assertion is a mismatch. A stored and an asserted counter of 0, which authenticators that keep no counter send, also passes. Renaming a passkey needs no proof. A rename or a delete that names a passkey the user does not hold answers `MfaPasskeyNotFoundException` (404, `52613`) before the transaction opens, and a delete answers it before any proof. Deleting one needs a reauthentication, which the passkey being deleted may supply, revokes every session but the caller's, and empties the backup codes when it was the last factor.

A passkey also logs a user in without a password when `loginWithPasskey` is on: [Login methods][ref-doc-concept-authentication-login]. Registration reads the `mfa` flag and never `loginWithPasskey`. A mobile client needs two files served from the RP id domain: [Production][ref-doc-production-variables].

## Challenge at login

A login whose first factor passes and whose user has an effective factor answers a challenge in place of tokens.

- The challenge is an `MfaChallenge` row of purpose `login`, created in the login transaction. The token is 48 random characters, and the row holds only its SHA-256 hash.
- The row seals what the session needs later: the device identity, the client kind, and the login method. The device push token is stored encrypted with `APP_ENCRYPTION_SECRET` and the user id as authenticated data.
- It expires after `mfa.challengeExpiresInMs`. The daily `purgeExpired` job of the `mfa` queue (`mfa.purgeExpiredCron`) deletes it `mfa.challengeRetentionInMs` after that.
- The response lists the `methods` the user can finish with: `totp` and `passkey` for each effective factor, and `backupCode` while codes remain. A passkey method comes with the WebAuthn request options.

`UserLoginVerifyMfaUseCase` finishes the login:

1. It reads the live challenge. A missing, expired, used, or wrong-purpose token answers `MfaChallengeInvalidException` (401, `52601`).
2. It loads the user and the factor state at once. A missing user answers `UserNotFoundException`, an inactive one `UserInactiveForbiddenException` (403, `51007`), and an unverified one `UserEmailNotVerifiedException` (403, `51015`). No effective factor answers `MfaNotEnabledException` (400, `52602`).
3. `MfaService.check` verifies the chosen method and writes nothing. The login request schema requires `method`; a flow whose schema makes it optional, such as a password reset or a reauthentication, answers `MfaMethodRequiredException` (400, `52604`) when it is missing. A method the flag switches off, the user has not enrolled, or a backup code with none left answers `MfaMethodUnavailableException` (400, `52605`). Neither counts an attempt.
4. A mismatch is counted in a transaction of its own and answers `MfaInvalidException` (401, `52600`), or `MfaPasskeyInvalidException` for a passkey. The failure that reaches `mfaMaxAttempts` answers `MfaAttemptMaxException` (403, `52603`).
5. A match runs one transaction. It claims the challenge with a guarded update, resets the budget, stamps the TOTP step or the passkey counter, or removes the used backup code, adds the `userMfaVerified` entry, and creates the session as any login does.

A password reset runs the same check when the account has MFA on: it proves one effective factor (a TOTP code or a passkey) or a backup code. A passkey proof also needs a `resetPassword` challenge, which the reset flow creates with the passkey request options.

## Reauthentication

A sensitive action asks for a fresh proof before it runs. The twelve actions are `deleteSelf`, `changePassword`, `mfaTotpEnable`, `mfaTotpDisable`, `mfaBackupCodeRegenerate`, `mfaPasskeyRegister`, `mfaPasskeyDelete`, `mobileNumberAdd`, `mobileNumberUpdate`, `mobileNumberDelete`, `sessionRevoke`, and `deviceRemove`. TOTP setup and logout of the caller's own session ask for none. The proof means an access token alone cannot change a credential, a factor, or a session.

The proof is keyed on the MFA state of the account:

- MFA on: the current password plus exactly one method, `totp`, `backupCode`, or `passkey`. A passkey is never the whole proof. Its challenge is an `MfaChallenge` row of purpose `reauthentication`, expiring after `mfa.challengeExpiresInMs`, and one action claims it. With `passkeyAllowed` off the proof answers `MfaMethodUnavailableException`.
- With MFA on, a missing method answers `MfaMethodRequiredException` (400, `52604`), and the `passkey` method with no challenge token answers `MfaChallengeInvalidException` (401, `52601`). Neither counts an attempt.
- MFA off: the email code bound to the action, plus the current password when the account holds one. The code works once within `verification.expiresInMinutes` and stays valid after a wrong attempt. A request with no code answers `UserReauthenticationOtpRequiredException` (400, `51029`) and a wrong code `UserReauthenticationOtpInvalidException` (400, `51030`), counted on no budget. A send inside `verification.resendInMinutes` of the latest code for the same user and action, used or not, answers `UserReauthenticationOtpResendLimitException` (429, `51028`).
- Asking for the email code is refused while MFA is on (`UserReauthenticationOtpNotAllowedException`, 400, `51027`), because email is no MFA method.
- `mfaTotpEnable` takes that proof plus the code of the new authenticator. While MFA is on, its `method` is `backupCode` or `passkey`, because no confirmed TOTP exists to prove.
- A factor being removed may prove its own removal: the passkey being deleted or the TOTP being disabled counts as the one method.

MFA is on while a factor is effective, so an account whose factors the `mfa` flag switches off proves itself as MFA off. A wrong password counts on the password budget before any MFA check runs and answers `UserPasswordNotMatchException` (400, `51009`), or `UserPasswordAttemptMaxException` (403, `51011`) when the count reaches the budget. A wrong MFA code counts on the MFA budget.

Each flow runs the checks in its use case before its work. The password check and the MFA check write nothing, and each mismatch counts on its own budget. The flow then completes each proof it checked first inside its one transaction.

`MfaDisableTotpUseCase` in `src/modules/mfa/use-cases/mfa.disable-totp.use-case.ts` shows that completion: the two proofs complete first, then the action runs and adds its entry and its `changeMfa` notification to the same transaction:

```typescript
await this.databaseService.withTransaction(async tx => {
    await this.userAuthService.completeReauthenticationInTx(
        tx,
        authContext,
        passwordCheck.isPasswordChecked,
        verificationId,
        false
    );
    await this.mfaService.completeReauthenticationInTx(
        tx,
        requestContext,
        apiKeyContext,
        authContext,
        mfaCheck
    );
    await this.mfaTotpService.disableInTx(tx, authContext.userId);
    await this.mfaService.clearBackupCodesIfNoFactorInTx(
        tx,
        authContext.userId
    );
    // ...
    await this.outboxService.addManyInTx(tx, [entry, effect]);
});
```

## Backup codes

- A user gets `mfa.backupCodes.count` codes of `mfa.backupCodes.length` uppercase alphanumeric characters. They are shown once.
- Only Argon2id hashes are stored, in `Mfa.backupCodes`. The enrollment rule under [TOTP](#totp) decides when a set is written, and the last factor's removal empties it.
- A code is consumed by its matched hash with a guarded write against the codes the transaction read, so one code cannot be spent twice.
- A reauthenticated user regenerates the whole set. Regenerating needs MFA on (`MfaNotEnabledException` otherwise, before any proof), and it works whether codes remain or not.
- The status read answers how many codes remain, never the codes.

## Attempts and lockout

One budget covers every MFA method in every flow (login, passkey login, password reset, TOTP enable, reauthentication), so switching methods earns no extra tries. Only `MfaService` counts.

1. A flow first asserts that no lock is running. It checks the credential without writing, so a mismatch is the one path that writes.
2. A mismatch is counted in a transaction of its own that adds the `userMfaVerificationFailed` entry. It commits on its own because the request then throws, so the count survives the failed request.
3. The failure that reaches `mfaMaxAttempts`, a metadata key of the `mfa` flag, zeroes the counter and sets `Mfa.lockedUntil` to `mfaLockDurationInMinutes` ahead, another metadata key of the same flag. The same transaction adds the `userMaxMfaAttemptReached` entry and the mandatory `loginLocked` notification.
4. While the lock runs, every MFA check answers `MfaAttemptMaxException` (403, `52603`).
5. A match, which a running lock never reaches, resets the counter and clears an ended lock.

A lock touches no status, session, or device. A status change to `active` clears it; a locked user stays `active`, so that reaches only an `inactive` user. An active user's lock ends with the clock or an admin MFA reset. The password lock is a separate budget on the user row: [Status and lockout][ref-doc-concept-user-lockout].

## Admin reset

An admin resets the MFA of a user who lost the factors.

1. The use case refuses the admin's own account, a target the admin does not outrank, and a blocked target (`UserNotSelfException`, 400, `51001`; `RoleRankForbiddenException`, 403, `50504`; `UserBlockedInvalidException`, 400, `51006`). It answers `MfaNotEnabledException` for a user with no stored factor, whatever the flag says.
2. It reads the recipient snapshot for the notification before the transaction opens.
3. One transaction deletes the TOTP row and every passkey, empties the backup codes, the counter, and the lock, and revokes every session of the user. It adds the `resetMfaByAdmin` notification, the actor entry `adminUserMfaReset`, and the target entry `userMfaResetByAdmin`.
4. The next login of the user asks for no MFA, and the user may enroll again.

<!-- REFERENCES -->

[ref-doc-concept-authentication]: authentication.md
[ref-doc-concept-authentication-login]: authentication.md#login-methods
[ref-doc-concept-session]: session.md
[ref-doc-concept-user]: user.md
[ref-doc-concept-user-password]: user.md#password-reset-and-history
[ref-doc-concept-user-forgot]: user.md#password-reset-and-history
[ref-doc-concept-user-lockout]: user.md#status-and-lockout
[ref-doc-guide-passkeys]: ../guides/passkeys.md
[ref-doc-feature-flag]: feature-flag.md
[ref-doc-reference-configuration-mfa]: ../reference/configuration.md#mfa
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-production-variables]: ../production.md#variables-set-by-hand
[ref-doc-reference-status-codes-mfa]: ../reference/status-codes.md#mfa
