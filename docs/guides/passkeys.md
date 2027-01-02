---
title: Passkeys Guide
description: Set the relying party and the allowed origins locally, register a passkey for a logged-in user, and log in with it.
---

# Passkeys Guide

Register a passkey from your browser client and log in with it, all against a local API. A passkey is also an MFA factor, which is worth knowing before you start.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Set the relying party and origins](#set-the-relying-party-and-origins)
    - [Register a passkey](#register-a-passkey)
    - [Log in with the passkey](#log-in-with-the-passkey)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [MFA][ref-doc-concept-mfa]: the factors, the challenge, the counter check, and the attempt budget
- [Login methods][ref-doc-concept-authentication]: how a passkey login creates a session
- [Sign-up and personal workspace][ref-doc-concept-user-signup]: the sign-up and email verification that give the account this guide uses
- [Integration triggers][ref-doc-reference-configuration-triggers]: the entry shapes of `MFA_PASSKEY_ORIGINS`
- [Variables set by hand][ref-doc-production-variables]: the passkey client files a mobile app needs and the production values
- [Seeded rows][ref-doc-reference-database-featureflag]: the `mfa` and `loginWithPasskey` flags
- [Social Login Guide][ref-doc-guide-social-login]: the other passwordless login
- [HTTP Contract Reference][ref-doc-reference-http-contract]: the envelope and the metadata fields of the answers shown under Check the result
- [Status Codes Reference: `mfa`][ref-doc-reference-status-codes-mfa]: the code and message of each MFA exception

## Prerequisites

- A running local API with a seeded database. The seed enables the `mfa` flag with `passkeyAllowed` set to `true` and `passkeyMaxPerUser` set to `10`, and the `loginWithPasskey` flag.
- A browser client served from a secure context. `localhost` counts as one.
- The default API key, sent as `<key>:<secret>` ([Seeded rows][ref-doc-reference-database-apikey]).
- A verified account with a password, whose mailbox you read and AWS SES can send to. The reauthentication email code goes to the logged-in account's own address, and nobody reads the mailbox of a seeded account such as `user@mail.com`. Sign up with your own address through `POST /api/v1/public/user/sign-up`, then verify it: the verification email links a token, which `PATCH /api/v1/public/user/email/verify` takes as `token`. In the SES sandbox the address must be a verified SES identity. The sign-up fields and the verification flow are in [Sign-up and personal workspace][ref-doc-concept-user-signup].
- An access token for that account, from `POST /api/v1/public/user/login/credential`.
- SES configured, because a passkey that is the account's first factor is registered with MFA off, and the reauthentication email code of that case goes through SES ([Required: AWS SES][ref-doc-concept-dependencies]).
- The client's origin: its scheme, host, and port, with no path and no trailing slash.

## Steps

Take the three tasks in order, since each one needs the result of the one before it.

### Set the relying party and origins

1. Set `MFA_PASSKEY_RP_ID` and `MFA_PASSKEY_ORIGINS` in `.env`. Locally `MFA_PASSKEY_RP_ID` holds `localhost`: a bare domain with no scheme or port, which the host of every client origin equals or sits under. Put the client's origin from Prerequisites in `MFA_PASSKEY_ORIGINS`, a comma-separated list. The browser reports the page's origin, and the `.env.example` value `http://localhost:3000` matches only a client served on that port. The local `REQUEST_CORS_ALLOWED_ORIGINS=*` lets a client on another port call the API. `.env.example` holds the local values:

    ```env
    MFA_PASSKEY_RP_ID=localhost
    MFA_PASSKEY_ORIGINS=http://localhost:3000
    ```

    A `*` entry admits any origin outside production, which suits a quick test. The other entry shapes are in [Integration triggers][ref-doc-reference-configuration-triggers].

2. Restart the API, because configuration is read at boot.

### Register a passkey

The challenge of step 1 lives `mfa.challengeExpiresInMs` (5 minutes, answered as `expiresInMs`), and the email code of step 3 lives `verification.expiresInMinutes` (5 minutes). Finish steps 1 to 4 inside those 5 minutes.

1. Ask for the registration options as the logged-in user, whose account holds a password (an account with none answers `UserPasswordNotSetException`, 400, `51033`). The answer holds a `challengeToken`, its `expiresInMs`, and the WebAuthn `passkeyOptions`:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/shared/mfa/passkey/registration/generate \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <accessToken>'
    ```

2. In the browser, parse `passkeyOptions` with `PublicKeyCredential.parseCreationOptionsFromJSON`, pass the result as `publicKey` to `navigator.credentials.create`, and send `credential.toJSON()` as `registrationResponse`. The API requires user verification and a resident key, so the authenticator prompts for a biometric or a PIN.
3. With MFA off, ask for the reauthentication email code. The answer holds no code: it arrives by email at the account's address. With MFA on, skip this step, because email is no MFA method and the route answers `UserReauthenticationOtpNotAllowedException` (400, `51027`):

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/shared/user/reauthentication/send \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <accessToken>' \
      -H 'content-type: application/json' \
      -d '{ "action": "mfaPasskeyRegister" }'
    ```

4. Send the credential back with the challenge token and a name, plus the reauthentication proof ([Reauthentication][ref-doc-concept-mfa-reauthentication]). With MFA off, send the current password and the `otp` from the email. With MFA on, send the current password and one `method`: `totp` or `backupCode` with `code` or `backupCode`, or `passkey` with `passkeyChallengeToken` and `passkeyResponse` from `POST /api/v1/shared/mfa/passkey/reauthentication/generate`:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/shared/mfa/passkey/register \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <accessToken>' \
      -H 'content-type: application/json' \
      -d '{ "challengeToken": "<challengeToken>", "name": "laptop", "registrationResponse": <credentialJson>, "password": "<currentPassword>", "otp": "<emailCode>" }'
    ```

    The answer holds the passkey and, when the account holds no backup codes (as with its first factor), a fresh set of them. The codes are shown once, so store them. The account holder receives the `changeMfa` email and push.

### Log in with the passkey

1. Ask for the options with no credentials. The route is public and needs the default key, and it answers a `challengeToken`, its `expiresInMs`, and `passkeyOptions`:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/public/user/login/passkey/generate \
      -H 'x-api-key: <key>:<secret>'
    ```

2. In the browser, parse `passkeyOptions` with `PublicKeyCredential.parseRequestOptionsFromJSON`, pass the result as `publicKey` to `navigator.credentials.get`, and send `assertion.toJSON()` as `passkeyResponse` with the challenge token, the client kind, and the device. `from` is `website` or `mobile`, and `device.platform` is `ios`, `android`, or `web`:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/public/user/login/passkey \
      -H 'x-api-key: <key>:<secret>' \
      -H 'content-type: application/json' \
      -d '{ "challengeToken": "<challengeToken>", "passkeyResponse": <assertionJson>, "from": "website", "device": { "fingerprint": "<32 to 128 characters>", "platform": "web" } }'
    ```

A mobile client also needs `/.well-known/apple-app-site-association` for iOS and `/.well-known/assetlinks.json` for Android, served from the RP id domain, and an `android:apk-key-hash:<hash>` origin for Android: [Variables set by hand][ref-doc-production-variables].

## Check the result

1. The login answers `isMfaRequired: false` with `tokens`. A passkey alone logs in, so no MFA challenge follows:

    ```json
    {
        "statusCode": 200,
        "message": "You're logged in with your passkey.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "data": {
            "isMfaRequired": false,
            "lastWorkspaceId": "676a1f0e8b3c2a5d4e6f7081",
            "lastWorkspaceChangedAt": null,
            "tokens": {
                "tokenType": "Bearer",
                "roleType": "user",
                "expiresInSeconds": 3600,
                "accessToken": "<accessToken>",
                "refreshToken": "<refreshToken>"
            }
        }
    }
    ```

2. Read the MFA status as the logged-in user. It lists the passkey with its name, device type, `backedUp`, and `lastUsedAt`. A passkey makes `isEnabled` true, and the first factor of the account brings the 8 backup codes the registration answer showed:

    ```bash
    curl -s http://localhost:3000/api/v1/shared/mfa/status/get \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <accessToken>'
    ```

    The answer reads like this, with the id, the name, and the dates of your own passkey:

    ```json
    {
        "statusCode": 200,
        "message": "Here is your MFA status.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        },
        "data": {
            "isEnabled": true,
            "backupCodesRemaining": 8,
            "totp": {
                "isEnabled": false,
                "isPendingConfirmation": false,
                "confirmedAt": null,
                "lastUsedAt": null
            },
            "passkeys": [
                {
                    "id": "676a2b4c8b3c2a5d4e6f70a1",
                    "name": "laptop",
                    "deviceType": "multiDevice",
                    "backedUp": true,
                    "createdAt": "2026-12-23T07:28:40.552Z",
                    "lastUsedAt": "2026-12-23T07:30:05.412Z"
                }
            ]
        }
    }
    ```

3. Check the origin list on an authenticator that holds no passkey for the account, so before the Register task or after deleting the passkey. In `MFA_PASSKEY_ORIGINS`, replace the client's origin with a different exact origin, such as `http://localhost:4000`, and keep no `*` entry. The list needs at least one entry. Restart the API, because configuration is read at boot. Run steps 1, 2, and 4 of the Register task from the client's origin. The register call answers `MfaPasskeyInvalidException` (401, `52610`). The origin is checked before any reauthentication proof, so the body needs only `challengeToken`, `name`, and `registrationResponse`. Restore the origin and restart again. The error answer carries this body:

    ```json
    {
        "statusCode": 52610,
        "statusCodeKey": "passkeyInvalid",
        "module": "mfa",
        "message": "Your passkey couldn't be verified. Try again.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7"
        }
    }
    ```

4. After the Register task, start a second registration on the same authenticator. The browser refuses it (`InvalidStateError`), so no register call follows.
5. Turn the login flag off as an admin. Log in as `superadmin@mail.com` ([Seeded rows][ref-doc-reference-database-user]), read the flag id from `GET /api/v1/admin/feature-flag/list`, and replace the status of `loginWithPasskey`. The update sends `isEnable`, `rolloutPercent`, and `targetUserIds` together, and the seeded flag holds `100` and an empty list:

    ```bash
    curl -s -X PATCH http://localhost:3000/api/v1/admin/feature-flag/update/<featureFlagId>/status \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <adminAccessToken>' \
      -H 'content-type: application/json' \
      -d '{ "isEnable": false, "rolloutPercent": 100, "targetUserIds": [] }'
    ```

    The change applies once the cache invalidation job has run: open BullBoard at `http://localhost:3010` and look for the completed job in the `cache` queue. Then the two login routes answer `FeatureFlagDisabledException` (404, `50601`), and registration keeps working because it reads the `mfa` flag only. Send the same call with `"isEnable": true`, wait for the job again, and confirm the login works before check 6.

6. Count a failed assertion on the account's MFA budget. Ask for options from `POST /api/v1/public/user/login/passkey/generate`, get the assertion in the browser, change the `signature` value inside `assertion.toJSON()` to another base64url string, and send it to `POST /api/v1/public/user/login/passkey`. The credential id is the registered one, so the call answers `MfaPasskeyInvalidException` (401, `52610`) and counts one attempt. `mfaMaxAttempts` and `mfaLockDurationInMinutes` are metadata of the `mfa` flag ([Seeded rows][ref-doc-reference-database-featureflag]). The failure that reaches `mfaMaxAttempts` answers `MfaAttemptMaxException` (403, `52603`), and every MFA check of the account, login, reauthentication, and registration included, answers it until the lock ends. Run this check last. An unknown credential id answers `MfaPasskeyInvalidException` (401, `52610`) and counts nothing.

## Related tasks

- [Social Login Guide][ref-doc-guide-social-login]: configure GitHub and Google.
- [Route Protection Guide][ref-doc-guide-route-protection]: stack the guards on a route.

<!-- REFERENCES -->

[ref-doc-concept-mfa]: ../concepts/mfa.md
[ref-doc-concept-mfa-reauthentication]: ../concepts/mfa.md#reauthentication
[ref-doc-concept-authentication]: ../concepts/authentication.md#login-methods
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-reference-database-apikey]: ../reference/database.md#apikey
[ref-doc-reference-database-user]: ../reference/database.md#user
[ref-doc-reference-database-featureflag]: ../reference/database.md#featureflag
[ref-doc-reference-status-codes-mfa]: ../reference/status-codes.md#mfa
[ref-doc-production-variables]: ../production.md#variables-set-by-hand
[ref-doc-guide-social-login]: social-login.md
[ref-doc-concept-dependencies]: ../concepts/dependencies.md#required-aws-ses
[ref-doc-concept-user-signup]: ../concepts/user.md#sign-up-and-personal-workspace
[ref-doc-guide-route-protection]: route-protection.md
[ref-doc-reference-http-contract]: ../reference/http-contract.md
