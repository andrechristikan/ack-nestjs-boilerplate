---
title: Social Sign-In Guide
description: Configure Google, Apple, and GitHub credentials for local development, request a nonce for Google and Apple, and sign in with a provider ID token or a GitHub authorization code.
---

# Social Sign-In Guide

This guide shows how to turn Google, Apple, and GitHub sign-in on locally and call the login routes, for a developer who builds a client that signs users in with a provider account.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [Authentication][ref-doc-concept-authentication]: the guards, the nonce, the GitHub code exchange, and how a social login resolves its user
- [Dependencies][ref-doc-concept-dependencies]: the 501 an unset provider answers and the 503 an unreachable one answers
- [Configuration Reference][ref-doc-reference-configuration-triggers]: the variables that turn each provider on
- [Seeded rows][ref-doc-reference-database-featureflag]: the `loginWithGoogle`, `loginWithApple`, and `loginWithGithub` flags
- [Route Protection Guide][ref-doc-guide-route-protection]: where the social guard sits in a route's stack
- [Installation][ref-doc-installation]: the local `.env` file

## Prerequisites

- A running local API with a seeded database. The seed enables the `loginWithGoogle`, `loginWithApple`, and `loginWithGithub` flags, each with `signUpAllowed` set to `true` ([Installation][ref-doc-installation]).
- A Google Cloud project for Google, an Apple Developer account for Apple, and a GitHub account that owns an OAuth app for GitHub.
- For Google and Apple, a client that can request an ID token from the provider and pass a nonce to the provider's sign-in request.
- For GitHub, a client that runs the OAuth authorization-code flow with PKCE and keeps the code verifier until it calls the API.
- The default API key of the local seed, sent as `<key>:<secret>` ([Seeded rows][ref-doc-reference-database-apikey]).

## Steps

1. For Google, create an OAuth 2.0 web client ID in the [Google Cloud Console][ref-google-console] and put it in `AUTH_SOCIAL_GOOGLE_CLIENT_ID`. The API verifies each ID token with the audience set to this id. An Android client passes the web client id as `setServerClientId` ([Credential Manager][ref-google-android]) and an iOS client as `serverClientID` ([Google Sign-In SDK][ref-google-ios]), so the token's `aud` is the web client id. A token minted with another client id as its audience answers `AuthSocialGoogleInvalidException` (401, `50803`). A web client on Google Identity Services registers `http://localhost` and `http://localhost:<port>` as authorized JavaScript origins for local development ([Get your Google API client ID][ref-google-web]).
2. For Apple, list every identifier your clients sign in with in `AUTH_SOCIAL_APPLE_CLIENT_IDS`. A native iOS app's token carries the app's bundle id as `aud`, and the app needs the Sign in with Apple capability and no domain or return URL ([Configuring your environment][ref-apple-native]). A web client uses a Services ID, listed beside the bundle id, and registers a domain and an absolute HTTPS return URL ([Configure Sign in with Apple for the web][ref-apple-web]). For local web testing, register the domain of an HTTPS tunnel to the local client, because Apple takes no `localhost` or plain-`http` return URL. The API accepts a token minted for any identifier you list.
3. For GitHub, register an OAuth app in the [GitHub developer settings][ref-github-oauth-app]. Set its authorization callback URL to the redirect URI your client uses. Generate a client secret, then put the app's client id in `AUTH_SOCIAL_GITHUB_CLIENT_ID` and the secret in `AUTH_SOCIAL_GITHUB_CLIENT_SECRET`. The API exchanges each code with that id and secret, so the code must come from that app. Your client requests the `user:email` scope, because the API reads the account's email list ([Scopes for OAuth apps][ref-github-scopes]). Your client sends a PKCE challenge with the method `S256` in the authorization request, because GitHub supports no other method ([Authorizing OAuth apps][ref-github-authorize]). Your client keeps the `redirect_uri` value of that request and sends it to the API as `redirectUri`.
4. Set the credentials in `.env`. Leave a variable empty to keep that provider off. GitHub is off while both of its variables are empty, and the boot fails when only one is set:

    ```env
    AUTH_SOCIAL_GOOGLE_CLIENT_ID=<googleClientId>
    AUTH_SOCIAL_APPLE_CLIENT_IDS=<commaSeparatedAppleClientIds>
    AUTH_SOCIAL_GITHUB_CLIENT_ID=<githubClientId>
    AUTH_SOCIAL_GITHUB_CLIENT_SECRET=<githubClientSecret>
    ```

5. Restart the API, because configuration is read at boot.
6. For Google and Apple, ask for a nonce. GitHub needs none. The route is public and needs the default key ([Seeded rows][ref-doc-reference-database-apikey]). The answer holds the plain `nonce` and its `expiredAt`, five minutes ahead:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/public/auth/social/nonce/create \
      -H 'x-api-key: <key>:<secret>'
    ```

7. For Google and Apple, pass the plain `nonce` to the provider's sign-in request, so the ID token carries it in its `nonce` claim. The API hashes the token's `nonce` claim and matches it against its stored hash, so a client that hashes the nonce first (as Firebase's Apple samples do) answers `AuthSocialNonceInvalidException`. Each login spends one nonce, so ask for a fresh one per attempt.
8. Every social login body carries the device and the client kind, and the account fields. It sends `from`, `device`, `username`, `countryId`, `cookies`, and `marketing`, plus optionally `name` and `inviteToken`; a sign-in to an existing account ignores the account fields. `from` is `website` or `mobile`, and `device.platform` is `ios`, `android`, or `web`. For Google and Apple, send the ID token as the bearer of the login route. Use `POST /api/v1/public/user/login/social/apple` for Apple:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/public/user/login/social/google \
      -H 'x-api-key: <key>:<secret>' \
      -H 'authorization: Bearer <idToken>' \
      -H 'content-type: application/json' \
      -d '{ "from": "website", "device": { "fingerprint": "<32 to 128 characters>", "platform": "web" }, "username": "jane-doe", "countryId": "<countryId>", "cookies": false, "marketing": false }'
    ```

    `countryId` is an `id` from `GET /api/v1/public/country/list`; the seed writes Indonesia ([Seeded rows][ref-doc-reference-database-country]).

9. For GitHub, send the body fields of step 8 and add `code`, `redirectUri`, and `codeVerifier`, with no `Authorization` header. `code` is the code GitHub returned to the redirect URI. `redirectUri` is the `redirect_uri` value the client sent in the authorization request. `codeVerifier` is the PKCE verifier of 43 to 128 characters from `A-Z a-z 0-9 - . _ ~`:

    ```bash
    curl -s -X POST http://localhost:3000/api/v1/public/user/login/social/github \
      -H 'x-api-key: <key>:<secret>' \
      -H 'content-type: application/json' \
      -d '{ "code": "<code>", "redirectUri": "<redirectUri>", "codeVerifier": "<codeVerifier>", "from": "website", "device": { "fingerprint": "<32 to 128 characters>", "platform": "web" }, "username": "jane-doe", "countryId": "<countryId>", "cookies": false, "marketing": false }'
    ```

    The account needs a primary email verified at GitHub, and its numeric user id is the link to the local user. An account with no verified primary email answers `AuthSocialGithubInvalidException` (401, `50814`). A body that misses one of the three GitHub keys answers `AuthSocialGithubRequiredException` (401, `50813`).

10. To refuse new accounts and allow sign-in only for existing ones, act as an admin: read the flag id from `GET /api/v1/admin/feature-flag/list`, then send `PUT /api/v1/admin/feature-flag/update/<featureFlagId>/metadata` with every metadata key the flag holds and `signUpAllowed: false` (the key set is fixed). The change applies once the cache invalidation job runs. A sign-in with no matching account then answers `UserNotFoundException` (404, `51000`).

## Check the result

1. The answer of a first sign-in carries `isMfaRequired: false` and `tokens`. A user with an MFA factor gets `isMfaRequired: true` and a challenge instead ([MFA][ref-doc-concept-mfa-challenge]).
2. Send the same Google or Apple ID token again. It answers `AuthSocialNonceInvalidException` (401, `50812`), because the first request spent the nonce. Send the same GitHub code again and it answers `AuthSocialGithubInvalidException` (401, `50814`), because GitHub accepts a code once.
3. Leave the provider's variables empty, restart, and call its route with a well-formed body. It answers 501: `AuthSocialGoogleNotConfiguredException` (`50806`), `AuthSocialAppleNotConfiguredException` (`50807`), or `AuthSocialGithubNotConfiguredException` (`50815`).
4. Send a token minted for another client id. It answers `AuthSocialGoogleInvalidException` (`50803`) or `AuthSocialAppleInvalidException` (`50805`), both 401. A GitHub code that GitHub rejects as incorrect or expired, a `redirectUri` that differs from the authorization request, or a `codeVerifier` that does not match the PKCE challenge of that request, answers `AuthSocialGithubInvalidException` (401, `50814`). Any other error GitHub returns for the exchange answers 500.
5. As an admin, send `PATCH /api/v1/admin/feature-flag/update/<featureFlagId>/status` with `isEnable: false`; it applies once the cache invalidation job runs. The route then answers `FeatureFlagDisabledException` (404, `50601`) before it reads the token or the code.

## Related tasks

- [Passkeys Guide][ref-doc-guide-passkeys]: sign a user in with a passkey.
- [Route Protection Guide][ref-doc-guide-route-protection]: stack the guards on a route.

<!-- REFERENCES -->

[ref-google-console]: https://console.cloud.google.com/
[ref-google-android]: https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation
[ref-google-ios]: https://developers.google.com/identity/sign-in/ios/reference/Classes/GIDConfiguration
[ref-google-web]: https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid
[ref-github-oauth-app]: https://github.com/settings/developers
[ref-github-authorize]: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
[ref-github-scopes]: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps
[ref-apple-native]: https://developer.apple.com/tutorials/data/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple.md
[ref-apple-web]: https://developer.apple.com/help/account/configure-app-capabilities/configure-sign-in-with-apple-for-the-web
[ref-doc-concept-authentication]: ../concepts/authentication.md#social-sign-in-and-its-nonce
[ref-doc-concept-dependencies]: ../concepts/dependencies.md#optional-adapters
[ref-doc-concept-mfa-challenge]: ../concepts/mfa.md#challenge-at-login
[ref-doc-reference-configuration-triggers]: ../reference/configuration.md#integration-triggers
[ref-doc-reference-database-apikey]: ../reference/database.md#apikey
[ref-doc-reference-database-country]: ../reference/database.md#country
[ref-doc-reference-database-featureflag]: ../reference/database.md#featureflag
[ref-doc-guide-route-protection]: route-protection.md
[ref-doc-guide-passkeys]: passkeys.md
[ref-doc-installation]: ../getting-started/installation.md
