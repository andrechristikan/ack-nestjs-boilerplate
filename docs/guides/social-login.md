---
title: Social Login Guide
description: Configure GitHub and Google for local development, request a nonce, send the user to the provider with PKCE, and post the authorization code to the login route, then refuse new accounts.
---

# Social Login Guide

Turn on GitHub and Google login locally, call the login routes from a client that logs users in with a provider account, and refuse new accounts through the feature flags. A quick look at how the code exchange and the nonce work makes the steps easier to follow.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
    - [Register the providers](#register-the-providers)
    - [Log in with a provider code](#log-in-with-a-provider-code)
    - [Refuse new accounts](#refuse-new-accounts)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Authentication][ref-doc-concept-authentication]: the code exchange, the nonce, the stored provider token and its revoke on self-deletion, and how a social login resolves its user
- [Optional adapters][ref-doc-concept-dependencies]: the 501 an unset provider answers and the 503 an unreachable one answers
- [Configuration Reference][ref-doc-reference-configuration-triggers]: the variables that turn each provider on
- [Seeded rows][ref-doc-reference-database-featureflag]: the `loginWithGithub` and `loginWithGoogle` flags
- [Feature Flag Reference][ref-doc-reference-feature-flag-metadata]: the metadata rules the flag update follows
- [Queue Guide][ref-doc-guide-queue]: BullBoard, where the cache invalidation job shows
- [Route Protection Guide][ref-doc-guide-route-protection]: where the social guard sits in a route's stack
- [Installation][ref-doc-installation]: the local `.env` file
- [HTTP Contract Reference][ref-doc-reference-http-contract]: the envelope and the metadata fields of the answers shown under Check the result

## Prerequisites

- A running local API with a seeded database. The seed enables the `loginWithGithub` and `loginWithGoogle` flags, each with `signUpAllowed` set to `true` ([Installation][ref-doc-installation]).
- A GitHub account that can register an OAuth app, and a Google Cloud project for Google.
- A client that redirects the browser to the provider, receives the redirect at its own URL, and can compute a PKCE S256 challenge. The API serves no callback route.
- The default API key of the local seed, sent as `<key>:<secret>` ([Seeded rows][ref-doc-reference-database-apikey]).
- A `countryId` for the sign-up fields. The nonce lasts five minutes and the provider code is short-lived, so fetch the id before the login steps. The route is public and needs the default key. Copy the `id` of an item the answer lists; the seed writes Indonesia ([Seeded rows][ref-doc-reference-database-country]):

    ```bash
    curl -s http://localhost:3000/api/v1/public/country/list \
      -H 'x-api-key: <key>:<secret>'
    ```

- To refuse new accounts, you need an access token of `superadmin@mail.com`, which outranks the admin role the feature-flag routes require. Log in with `POST /api/v1/public/user/login/credential`; its local password is in [Seeded rows][ref-doc-reference-database-user].

## Steps

Work through the three tasks in order: register the providers, log in, and then refuse new accounts.

### Register the providers

1. For GitHub, register an OAuth app in the [GitHub developer settings][ref-github-apps] with the client's callback URL as its authorization callback URL. Copy the client id and generate a client secret.
2. For Google, create an OAuth 2.0 client of the type Web application in the [Google Cloud Console][ref-google-console], and add the client's callback URL as an authorized redirect URI. A mobile client uses this Web client too: it opens the provider in a browser tab and receives an https redirect ([Web server apps][ref-google-web]). Copy the client id and the client secret.
3. Set the variables in `.env`. Each provider needs its client id and its client secret together, and leaving both empty keeps that provider off. A partial pair fails the boot: `AppEnvSchema` names each missing key as `<KEY> is required when a GitHub login key is set` (`a Google login key is set` for Google), and `bootstrapFailed` logs it as a fatal error and exits with code 1. `.env.example` holds the four keys:

    ```env
    AUTH_SOCIAL_GOOGLE_CLIENT_ID=<googleClientId>
    AUTH_SOCIAL_GOOGLE_CLIENT_SECRET=<googleClientSecret>

    AUTH_SOCIAL_GITHUB_CLIENT_ID=<githubClientId>
    AUTH_SOCIAL_GITHUB_CLIENT_SECRET=<githubClientSecret>
    ```

4. Restart the API, because configuration is read at boot.

### Log in with a provider code

1. Ask for a nonce. The route is public and needs the default key ([Seeded rows][ref-doc-reference-database-apikey]). The answer holds the plain `nonce` and its `expiredAt`, five minutes ahead:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/public/auth/social/nonce/create \
      -H 'x-api-key: <key>:<secret>'
    ```

2. Draw a random PKCE `code_verifier` of 43 to 128 characters from `A-Z`, `a-z`, `0-9`, `-`, `.`, `_`, and `~`, and compute its S256 `code_challenge`. Keep the verifier at the client.
3. Redirect the browser to the provider's authorize page. The nonce travels in a different parameter for each provider:
    - GitHub: `https://github.com/login/oauth/authorize` with `client_id`, `redirect_uri`, `scope=user:email`, `state=<nonce>`, `code_challenge`, and `code_challenge_method=S256` ([Authorizing OAuth apps][ref-github-authorize]).
    - Google: `https://accounts.google.com/o/oauth2/v2/auth` with `client_id`, `redirect_uri`, `response_type=code`, `scope=openid email`, `access_type=offline`, `nonce=<nonce>`, `state=<state>`, `code_challenge`, and `code_challenge_method=S256`. Google's `state` is a random value the client draws and keeps.
4. On the redirect to the client, read the `code`. Check that the returned `state` equals the one the client sent: for GitHub that value is the nonce, for Google the random value from step 3. The API reads no `state`. A code is short-lived and works once.
5. Post the code to the provider's login route. The body requires `code`, `redirectUri`, `codeVerifier`, `nonce`, `from`, `device`, and the sign-up fields `username`, `countryId`, `cookies`, and `marketing`, and accepts the optional `name` and `inviteToken`. The sign-up fields are required on every call and are used only when the call creates the account. `redirectUri` is the one the authorize request carried. `from` is `website` or `mobile`. `device` carries a `fingerprint` of 32 to 128 characters and a `platform` of `ios`, `android`, or `web`. The command posts to the Google route; GitHub takes `POST /api/v1/public/user/login/social/github` with the same body:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/public/user/login/social/google \
      -H 'x-api-key: <key>:<secret>' \
      -H 'content-type: application/json' \
      -d '{ "code": "<code>", "redirectUri": "<redirectUri>", "codeVerifier": "<codeVerifier>", "nonce": "<nonce>", "from": "website", "device": { "fingerprint": "<32 to 128 characters>", "platform": "web" }, "username": "jane-doe", "countryId": "<countryId>", "cookies": false, "marketing": false }'
    ```

### Refuse new accounts

Each provider has its own flag, `loginWithGithub` and `loginWithGoogle`, so refusing new accounts for both providers takes one update each.

1. Read the flag id from the list, with the access token of the superadmin:

    ```bash
    curl -s http://localhost:3000/api/v1/admin/feature-flag/list \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <accessToken>'
    ```

2. Send the metadata update for the flag. The body holds every metadata key the flag stores, and `loginWithGithub` and `loginWithGoogle` store `signUpAllowed` alone, as the seed writes them (`src/migration/data/migration.feature-flag.data.ts`; [Metadata rules][ref-doc-reference-feature-flag-metadata]):

    ```bash
    curl -s -X PUT http://localhost:3000/api/v1/admin/feature-flag/update/<featureFlagId>/metadata \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <accessToken>' \
      -H 'content-type: application/json' \
      -d '{ "metadata": { "signUpAllowed": false } }'
    ```

3. Wait for the cache invalidation job. Open BullBoard at `http://localhost:3010` (Compose `deps` profile) and check that the `cache` queue holds a completed job ([Queue Guide][ref-doc-guide-queue]). A login with no matching account then answers `UserNotFoundException` (404, `51000`).

## Check the result

1. The answer of a login carries `isMfaRequired: false` and `tokens`. A user with an MFA factor gets `isMfaRequired: true` and a challenge instead ([Challenge at login][ref-doc-concept-mfa-challenge]). The Google route answers this body, and the GitHub route answers the same shape with the message `You're logged in with GitHub.`:

    ```json
    {
        "statusCode": 200,
        "message": "You're logged in with Google.",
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

2. As that user, send `GET /api/v1/shared/user/social/list` with the access token. It lists the linked provider with its `createdAt` and `updatedAt` and never a token. The route pages by cursor and accepts no search or filter, so `metadata` carries the cursor fields and no `search` or `filters`, and `count` is absent:

    ```json
    {
        "statusCode": 200,
        "message": "Here are your linked social accounts.",
        "metadata": {
            "language": "en",
            "timestamp": "2022-08-10T14:22:17.231+07:00",
            "timezone": "Asia/Jakarta",
            "version": "1",
            "repoVersion": "1.0.0",
            "requestId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "correlationId": "01966c9a-2b8d-7000-a957-4e1c1de0c8f7",
            "type": "cursor",
            "hasNext": false,
            "hasPrevious": false,
            "perPage": 20,
            "orderBy": "latest",
            "availableSearch": [],
            "availableOrderBy": ["latest"]
        },
        "data": [
            {
                "id": "676a1f9a8b3c2a5d4e6f7090",
                "createdAt": "2026-12-23T07:22:17.231Z",
                "updatedAt": "2026-12-23T07:22:17.231Z",
                "provider": "socialGoogle"
            }
        ]
    }
    ```

3. Post the same body again. The API asks the provider to verify the code before it consumes the nonce, and the provider refuses the spent code, so the route answers `AuthSocialGithubInvalidException` (`50811`) or `AuthSocialGoogleInvalidException` (`50803`), both 401. Authorize again for a fresh code, post it with the spent nonce, and the route answers `AuthSocialNonceInvalidException` (401, `50809`).
4. Omit `codeVerifier` or send one shorter than 43 characters. The route answers `AuthSocialGithubRequiredException` (`50810`) or `AuthSocialGoogleRequiredException` (`50802`), both 401, before any provider call.
5. Leave both keys of a provider empty, restart, and post the login body to its route. It answers 501: `AuthSocialGithubNotConfiguredException` (`50812`) or `AuthSocialGoogleNotConfiguredException` (`50804`). Set the keys again and restart to restore the provider. A wrong client id or client secret answers 500 (`AppUnknownException`) on a login with a fresh code and nonce, and the application logs the provider's error.
6. Log in with a GitHub account whose primary email is unverified. The route answers `AuthSocialGithubEmailUnverifiedException` (401, `50813`).
7. As the superadmin, send `PATCH /api/v1/admin/feature-flag/update/<featureFlagId>/status` with `isEnable: false` and the flag's current `rolloutPercent` and `targetUserIds`; it applies once the cache invalidation job runs. The login route then answers `FeatureFlagDisabledException` (404, `50601`) before it reads the body. Send the same update with `isEnable: true` to turn the flag back on.

## Related tasks

- [Passkeys Guide][ref-doc-guide-passkeys]: log a user in with a passkey.
- [Route Protection Guide][ref-doc-guide-route-protection]: stack the guards on a route.

<!-- REFERENCES -->

[ref-github-apps]: https://github.com/settings/developers
[ref-github-authorize]: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
[ref-google-console]: https://console.cloud.google.com/
[ref-google-web]: https://developers.google.com/identity/protocols/oauth2/web-server
[ref-doc-concept-authentication]: ../concepts/authentication.md#social-login-and-its-nonce
[ref-doc-concept-dependencies]: ../concepts/dependencies.md#optional-adapters
[ref-doc-concept-mfa-challenge]: ../concepts/mfa.md#challenge-at-login
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-reference-database-apikey]: ../reference/database.md#apikey
[ref-doc-reference-database-country]: ../reference/database.md#country
[ref-doc-reference-database-featureflag]: ../reference/database.md#featureflag
[ref-doc-reference-database-user]: ../reference/database.md#user
[ref-doc-reference-feature-flag-metadata]: ../reference/feature-flag.md#metadata-rules
[ref-doc-reference-http-contract]: ../reference/http-contract.md
[ref-doc-guide-queue]: queue.md
[ref-doc-guide-route-protection]: route-protection.md
[ref-doc-guide-passkeys]: passkeys.md
[ref-doc-installation]: ../getting-started/installation.md
