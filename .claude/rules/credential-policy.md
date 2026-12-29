---
paths:
    - 'src/modules/auth/**'
    - 'src/modules/user/services/**'
    - 'src/modules/user/use-cases/**'
    - 'src/modules/session/services/**'
    - 'src/modules/session/use-cases/**'
    - 'src/modules/device/services/**'
    - 'src/modules/device/use-cases/**'
    - 'src/modules/notification/services/**'
    - 'src/modules/notification/use-cases/**'
    - 'src/modules/mfa/services/**'
    - 'src/modules/mfa/use-cases/**'
    - 'src/modules/password-history/**'
    - 'src/configs/mfa.config.ts'
    - 'src/configs/verification.config.ts'
    - 'src/configs/forgot-password.config.ts'
---

# Credential policy

MFA: `mfa.md`. Sessions: `session.md`. Login: `login.md`. Hashing: `security.md`.

## Passwords

- A new password (sign-up, change, reset) is 8 to 64 characters of any composition and passes `AuthPasswordService.assertAllowed`: absent from the `CommonPassword` table (no breached-password API and no in-memory list), case-insensitive, and free of every context word of `auth.password.contextWordMinLength` characters or more (app name, email local part, username, name, each split on non-alphanumerics). An admin-generated password skips it.
- Only an admin-issued temporary password expires, `auth.password.temporaryExpiresInMs` after issue; a password the user sets has no expiry. The password history and its reuse period apply to every new password.
- A password write (change, reset, admin reset) marks the user's unused `ForgotPassword` rows used, inside its transaction.

## Reauthentication

- Each flow of `EnumUserReauthenticationAction` sequences the proof in its use case before its work, over the `user` part (`UserAuthService`) and the `mfa` part (`MfaService`, `mfa.md`); each check writes nothing:
    1. the password check, `checkReauthenticationPassword`; a mismatch commits its count in a transaction of its own (`countFailedReauthenticationInTx`, adding `userReauthenticationFailed`, never `userLoginFailed`) and throws through `throwFailedReauthentication`;
    2. `MfaService.checkReauthentication`; a mismatch commits its count (`mfa.md`, the `userMfaVerificationFailed` entry) and throws through `MfaService.throwFailedAttempt`;
    3. `UserAuthService.getReauthenticationVerificationId`, the email code's id while MFA is off;
    4. on a match, first in the flow's one transaction, which it opens: `UserAuthService.completeReauthenticationInTx`, then `MfaService.completeReauthenticationInTx`.
- The proof is the current password when the account has one, plus one MFA method while MFA is on (`MfaService.check`: a TOTP code, a backup code, or a passkey against a `reauthentication` challenge) or the action-bound email code while MFA is off. TOTP setup and logout of the caller's own session take none.
- A mismatch counts on its own budget (`mfa.md`).
- The email code: `POST /shared/user/reauthentication/send` with the flow's action, refused while MFA is on. The code is bound to that action, works once within `verification.expiresInMinutes`, and stays valid after a wrong attempt; its resend window counts the latest code per user and action, used or not. The `reauthenticationOtp` kind is mandatory and sent by email.

## Retention

- Each owning module's daily `purgeExpired` (`queue.md`, Enqueuing) deletes a `PasswordHistory` row once past its `expiredAt`, the end of its reuse period, and an `MfaChallenge`, `Verification`, or `ForgotPassword` row `mfa.challengeRetentionInMs`, `verification.retentionInMs`, or `forgotPassword.retentionInMs` after its `expiredAt`.
- The verification and reset retentions stay no shorter than `analytic.maxWindowInMs`: admin cards count those rows over that window.
