---
paths:
    - 'src/modules/user/services/**'
    - 'src/modules/user/use-cases/**'
    - 'src/modules/user/utils/**'
    - 'src/modules/user/guards/**'
    - 'src/modules/auth/services/**'
    - 'src/modules/auth/use-cases/**'
    - 'src/modules/auth/guards/**'
    - 'src/modules/workspace/services/**'
    - 'src/modules/workspace/use-cases/**'
    - 'src/configs/user.config.ts'
    - 'src/configs/auth.config.ts'
    - 'src/modules/mfa/services/**'
    - 'src/modules/mfa/use-cases/**'
    - 'src/configs/mfa.config.ts'
---

# Login and accounts

MFA: `mfa.md`. Sessions: `session.md`. Role rank and policies: `role.md`. Passwords and reauthentication: `credential-policy.md`.

A login stamps the last login inside its transaction (`UserService.updateLoginInTx`). Each login use case upserts the device in that transaction (`DeviceService.upsertForLoginInTx`) and hands the result to `UserAuthService.createTokenAndSessionInTx`.

- `blocked` is final: no admin action on the account, a status change included, touches a blocked user, and an admin ownership transfer moves a workspace, a personal workspace included, away from one (`workspace.md`); `inactive` is reversible. Blocking or deactivating a user is never refused for the workspaces they own.
- The credential login answers one 401, `UserCredentialInvalidException`, after one argon2id hash, for an unknown email, a wrong password, a locked account, the failure that locks it, and an inactive or passwordless account. Only a wrong password on an active account that is not locked is counted and recorded; an attempt during the lock, the right password included, writes nothing; no answer is padded to a minimum time. The 403 for a spent attempt budget (`UserPasswordAttemptMaxException`, `MfaAttemptMaxException`) belongs to a reauthentication and the MFA checks. Forgot-password and resend-verification answer 200 in every account state, sending only when the account is eligible and outside the resend window (`forgotPassword.resendInMinutes`, `verification.resendInMinutes`).
- Sign-up (`UserSignUpUseCase`) answers 201 with one message whether or not an account holds the email. After its fail-fast `Promise.all` it asserts the username, then hashes the password, and only then branches on the account. For a held email it creates nothing and adds the `existingAccountSignUp` notification alone, which carries no verification link and no reset link.
- Every use case that creates a user (sign-up, first social login, admin create, admin import) creates their personal workspace in the same transaction. A sign-up or first social login that carries an invite creates it too, and also joins the inviting workspace and starts there.
- A credential login whose password matches an active, unverified account (`UserUtil.isUnverified`) sends a verification email when `UserVerificationService.isEmailResendable(user)` holds, then throws `UserEmailNotVerifiedException`, email sent or not. The check runs after the password matched and before the password-expiry check, so an unverified account with an expired password still gets the email.
- That login records `userVerificationEmailSent` only when it sends: the verification record, the `verificationEmail` effect (`notify.md`), and the entry share one transaction, committed before the throw.
- Password expiry gates credential logins only; `UserGuard` skips it when the access token's `loginWith` is not `credential`.
- A social login that matches an unverified credential account by the provider-verified email verifies that account and clears its password in one write, which leaves the email owner the sole credential holder.
- Social login covers GitHub and Google, no other provider. A social login is an authorization-code exchange in the provider's guard, run by the `verify` of one adapter service per provider (`AuthSocial<Provider>Service`), which `AuthService` calls; `AuthSocialService`'s typed map of the adapters serves revoke. An unset provider throws its not-configured exception first. GitHub and Google require PKCE; Google takes no hashed nonce in place of it. GitHub login serves github.com only; an unverified primary email answers `AuthSocialGithubEmailUnverifiedException`, never `AuthSocialGithubInvalidException`.
- A social login finds its user by `(provider, subject)` in `UserSocial`, never by email. With no link for the subject, the provider-verified email finds the account, or creates it where sign-up is allowed, and the login's transaction creates the link; an account that already holds a link for that provider answers the provider's invalid exception. Self-deletion removes the links. The social body is `UserCreateSocialRequestSchema` extended by the provider's fields: it requires sign-up's required fields, an existing account's login included.
- `UserSocial` stores the provider's revocable token sealed, beside the client id it was issued to; a later login overwrites both only when the provider returns a token, never forces a new one (no Google `prompt=consent`), and revokes nothing; self-deletion alone revokes the grant, never a logout or a session revoke, through the `user` queue job `revokeSocialToken`.
- A provider revoke whose token or grant is already gone (GitHub 404 or 422) completes its job. A token the code exchange returned for a login then refused is discarded: no `UserSocial` write, no revoke row.
- After the adapter's `verify` resolves, `AuthService` deletes the login's API-issued `AuthSocialNonce` row, whatever the login's outcome; a missing, unknown, expired, or used nonce answers `AuthSocialNonceInvalidException`. Issuing a nonce deletes the expired rows; no scheduled job purges them.
- An admin-created or imported user is verified at create, whatever the role; the temporary password reaches only that inbox.
- Admin import and admin export are jobs: each route answers with its `outboxId`. The admin is notified with `processResult`; the export's download link: `file.md`, CSV and PDF export.
- A passwordless change-password sets the first password.
- A passkey alone logs a user in (`UserLoginWithPasskeyUseCase`): the credential login's account checks, no further factor, `loginWith: passkey`. The `loginWithPasskey` flag alone gates it; registering a passkey reads the `mfa` flag and its `passkeyAllowed`, never `loginWithPasskey`.
- A password reset on an account with MFA on proves one enrolled method, a passkey included.
- A mobile-number verification send inside `verification.resendInMinutes` answers 200 and sends nothing.
- Self-deletion validates, consumes the reauthentication proof, and queues the `deleteSelf` job on the `user` queue; the account and its sessions stay live until the job commits. In one transaction the job rewrites `email` and `username` to `deleted.<id>` (`user.deleteSelfEmailPattern`, `user.deleteSelfUsernamePattern`), a value no sign-up accepts, which frees both for a new sign-up (never `deleted-<id>`, an email on a reserved domain, or the original value with the id appended), clears the credential and personal columns (`UserRepository.deleteSelfInTx`), and deletes the password history (`PasswordHistoryService.removeByUserInTx`). An `admin` or `superAdmin` account cannot delete itself.
- `UserUtil.hasBadWord` replaces every run of characters outside `a-z` and `A-Z` with one space and matches whole words: a word inside a longer token passes.
- A user who owns a workspace with any other member cannot delete their account until they transfer ownership, or, for their personal workspace (`workspace.md`), until they remove its other members. A workspace with no other member is deleted in the deletion job's transaction (`WorkspaceService.softDeleteManyInTx`), and the job pages its projects after the commit (`use-case.md`, Jobs).

## Use-case groups

The user module's login and sign-up flows are two groups of use cases:

- login: `UserLoginCredentialUseCase`, `UserLoginWithSocialUseCase` with its first-login sign-up, `UserLoginVerifyMfaUseCase`, and `UserLoginWithPasskeyUseCase` share `UserAuthService` (`user.auth.service.ts`); `UserLoginGeneratePasskeyUseCase`, `UserRefreshUseCase`, and `UserLogoutUseCase` belong to the group and need none of it.
- sign-up: `UserSignUpUseCase`, `UserCreateByAdminUseCase`, `UserImportByAdminUseCase` with `UserProcessImportByAdminUseCase`.

A service, util, interface, config key, or service method one flow uses takes that flow's concern, `auth` (login and reauthentication, `credential-policy.md`, Reauthentication; `IUserAuth*`) or `registration` (sign-up, `IUserRegistration*`); one both flows use takes its action concern, a config key included (`user.createTimeoutInMs`, `user.createBulkTimeoutInMs`). A predicate on the user row itself stays in `UserUtil` (`UserUtil.isUnverified`). `onboarding` names nothing in the user module.
