---
title: Status Codes Reference
description: The application status code, HTTP status, and message of every typed exception, grouped by owning module.
---

# Status Codes Reference

This page lists the `statusCode` of every typed exception with its HTTP status and message, for a developer who looks up the code of an error a client receives or the block a new code joins.

## Table of Contents

- [Related Documents](#related-documents)
- [Block map](#block-map)
- [Reading an entry](#reading-an-entry)
- [Module tables](#module-tables)

## Related Documents

- [Status Code Guide][ref-doc-guide-status-code]: the steps that allocate the next code of a block listed in the Block map and add its message
- [Error Handling][ref-doc-error-handling]: how an exception listed here becomes the error envelope
- [HTTP Contract Reference][ref-doc-http-contract]: the error envelope fields that carry `statusCode` and `module`
- [Dependencies][ref-doc-dependencies]: the unavailable and not-configured conditions behind the 503 and 501 exceptions
- [I18n][ref-doc-i18n]: how a message path listed here becomes the localized message

## Block map

Each owner holds one block of a hundred codes, and a block never has a gap: its members run from the block base. The folder column names the tree that owns the block, and the `module` field is the value the error envelope carries. The owners are the feature modules and the kit trees that declare a `*.status-code.enum.ts`, and those enum files are the machine registry.

| Base    | Folder             | `module` field    | Range           | Members |
| ------- | ------------------ | ----------------- | --------------- | ------- |
| `50000` | `app`              | `app`             | `50000`         | 1       |
| `50100` | `file`             | `file`            | `50100`–`50104` | 5       |
| `50200` | `pagination`       | `pagination`      | `50200`–`50211` | 12      |
| `50300` | `request`          | `request`         | `50300`–`50306` | 7       |
| `50400` | `session`          | `session`         | `50400`–`50401` | 2       |
| `50500` | `role`             | `role`            | `50500`–`50507` | 8       |
| `50600` | `feature-flag`     | `featureFlag`     | `50600`–`50603` | 4       |
| `50700` | `api-key`          | `apiKey`          | `50700`–`50708` | 9       |
| `50800` | `auth`             | `auth`            | `50800`–`50813` | 14      |
| `50900` | `country`          | `country`         | `50900`         | 1       |
| `51000` | `user`             | `user`            | `51000`–`51036` | 37      |
| `51100` | `policy`           | `policy`          | `51100`–`51104` | 5       |
| `51200` | `notification`     | `notification`    | `51200`–`51203` | 4       |
| `51300` | `device`           | `device`          | `51300`         | 1       |
| `51400` | `aws`              | `aws`             | `51400`         | 1       |
| `51500` | `term-policy`      | `termPolicy`      | `51500`–`51512` | 13      |
| `51600` | `workspace`        | `workspace`       | `51600`–`51628` | 29      |
| `51700` | `project`          | `project`         | `51700`–`51707` | 8       |
| `51800` | `storage`          | `storage`         | `51800`–`51806` | 7       |
| `51900` | `response`         | `response`        | `51900`–`51903` | 4       |
| `52000` | `activity-log`     | `activityLog`     | `52000`         | 1       |
| `52100` | `analytic`         | `analytic`        | `52100`         | 1       |
| `52200` | `helper`           | `helper`          | `52200`–`52202` | 3       |
| `52400` | `redis`            | `redis`           | `52400`         | 1       |
| `52600` | `mfa`              | `mfa`             | `52600`–`52613` | 14      |
| `52700` | `password-history` | `passwordHistory` | `52700`         | 1       |
| `52800` | `database`         | `database`        | `52800`         | 1       |
| `52900` | `firebase`         | `firebase`        | `52900`         | 1       |

A hundred from `50000` up that no block's range touches is free: `52300`, `52500`, and every hundred from `53000`. A new owner takes the lowest free hundred, which is `52300`.

## Reading an entry

- `statusCode` is the five-digit status code of the exception. It is not the HTTP status, which the table gives in its own column.
- `statusCodeKey` is the name of the enum member, shown in the first column. A client branches on `module` with `statusCodeKey`, which are more stable than the integer.
- The message path is `<module>.error.<descriptor>`, or an `http.*` path for a generic transport failure. The message is the English text of that path.
- A message with a placeholder shows it as `{name}`, and the exception fills it.
- A member that lists two message paths is raised by two exception classes that share one code.
- The `request` block holds the rejections of the request kit. `envNotAllowed` answers 404 like an unknown route, `contextMissing` marks a route whose guard or middleware did not write the value a reader asked for, and `payloadTooLarge` and `unsupportedMediaType` come from the body parser.
- The exception column names the class that carries the member.
- A 503 member is the unavailable exception of one kit or of the auth providers: `aws`, `database`, `firebase`, `redis`, `storage`, and `auth.providerUnavailable`. The `database` block is MongoDB. The `redis` block is the cache Redis, the instance the cache service and the rate limiter use, and a queue Redis outage throws no exception because the outbox row stays `pending`. A 501 member is a request that needs an optional integration whose credentials are unset: `auth.socialGoogleNotConfigured` and `auth.socialGithubNotConfigured` ([Dependencies][ref-doc-dependencies]).
- A framework `HttpException`, such as an unknown route or a rate-limit breach, has no member: its `statusCode` is the HTTP status and its `module` is `http` ([Error Handling][ref-doc-error-handling]).
- An exception that extends `AppUnknownException`, such as a boot or decorator error, has no member of its own and carries `50000`. A job failure carries no status code.

## Module tables

### `app`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `unknown` | `50000` | `AppUnknownException` | 500 (`INTERNAL_SERVER_ERROR`) | `http.serverError.internalServerError` | Something went wrong. Please try again later. |

### `file`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `requiredExtractFirst` | `50100` | `FileRequiredExtractFirstException` | 422 (`UNPROCESSABLE_ENTITY`) | `file.error.requiredExtractFirst` | This file has no rows to import. Add rows and try again. |
| `exceedMaxDataImport` | `50101` | `FileExceedMaxDataImportException` | 422 (`UNPROCESSABLE_ENTITY`) | `file.error.exceedMaxDataImport` | This file has too many rows to import. Split it into smaller files and try again. |
| `exceedMaxDataExport` | `50102` | `FileExceedMaxDataExportException` | 422 (`UNPROCESSABLE_ENTITY`) | `file.error.exceedMaxDataExport` | There are too many rows to export. Narrow the filter and try again. |
| `exceedMaxSizeExport` | `50103` | `FileExceedMaxSizeExportException` | 422 (`UNPROCESSABLE_ENTITY`) | `file.error.exceedMaxSizeExport` | The export is too large. Narrow the filter and try again. |
| `importInvalid` | `50104` | `FileImportException` | 422 (`UNPROCESSABLE_ENTITY`) | `file.error.importInvalid` | Some rows in your file aren't valid. Fix them and try again. |

### `pagination`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `filterInvalidValue` | `50200` | `PaginationFilterInvalidValueEnumException`, `PaginationFilterInvalidValueException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.filterInvalidValueEnum` or `pagination.error.filterInvalidValue` | The value for {property} isn't valid. Choose one of: {allowedValues}. / The value for {property} isn't valid. |
| `invalidPerPage` | `50201` | `PaginationInvalidPerPageException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.invalidPerPage` | The page size must be between 1 and {maxPerPage}. |
| `invalidCursorPaginationParams` | `50202` | `PaginationInvalidCursorPaginationParamsException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.invalidCursorPaginationParams` | These paging options aren't valid. Check them and try again. |
| `cursorTooLong` | `50203` | `PaginationCursorTooLongException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.cursorTooLong` | The cursor can't be longer than {maxCursorLength} characters. |
| `invalidCursorFormat` | `50204` | `PaginationInvalidCursorFormatException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.invalidCursorFormat` | This cursor isn't valid. Start again from the first page. |
| `invalidPage` | `50205` | `PaginationInvalidPageException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.invalidPage` | The page must be a whole number from 1 to {maxPage}. |
| `pageExceedsMaximum` | `50206` | `PaginationPageExceedsMaximumException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.pageExceedsMaximum` | The page can't be higher than {maxPage}. You asked for {receivedPage}. |
| `pageCannotBeLessThanOne` | `50207` | `PaginationPageCannotBeLessThanOneException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.pageCannotBeLessThanOne` | The page can't be lower than {minPage}. You asked for {receivedPage}. |
| `perPageExceedsMaximum` | `50208` | `PaginationPerPageExceedsMaximumException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.perPageExceedsMaximum` | The page size can't be higher than {maxPerPage}. You asked for {receivedPerPage}. |
| `perPageCannotBeLessThanOne` | `50209` | `PaginationPerPageCannotBeLessThanOneException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.perPageCannotBeLessThanOne` | The page size can't be lower than {minPerPage}. You asked for {receivedPerPage}. |
| `invalidCursorData` | `50210` | `PaginationInvalidCursorDataException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.invalidCursorData` | This cursor isn't valid. Start again from the first page. |
| `failedToDecodeCursor` | `50211` | `PaginationFailedToDecodeCursorException` | 422 (`UNPROCESSABLE_ENTITY`) | `pagination.error.failedToDecodeCursor` | This cursor isn't valid. Start again from the first page. |

### `request`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `validation` | `50300` | `RequestValidationException` | 422 (`UNPROCESSABLE_ENTITY`) | `request.error.validation` | Some of the information you entered isn't valid. Check it and try again. |
| `timeout` | `50301` | `RequestTimeoutException` | 408 (`REQUEST_TIMEOUT`) | `http.clientError.requestTimeOut` | The request took too long. Please try again. |
| `envNotAllowed` | `50302` | `RequestEnvNotAllowedException` | 404 (`NOT_FOUND`) | `http.clientError.notFound` | That couldn't be found. |
| `schemaMissing` | `50303` | `RequestSchemaMissingException` | 500 (`INTERNAL_SERVER_ERROR`) | `request.error.schemaMissing` | Something went wrong. Please try again later. |
| `contextMissing` | `50304` | `RequestContextMissingException` | 500 (`INTERNAL_SERVER_ERROR`) | `request.error.contextMissing` | Something went wrong. Please try again later. |
| `payloadTooLarge` | `50305` | `RequestPayloadTooLargeException` | 413 (`PAYLOAD_TOO_LARGE`) | `request.error.payloadTooLarge` | What you sent is too large. Reduce its size and try again. |
| `unsupportedMediaType` | `50306` | `RequestUnsupportedMediaTypeException` | 415 (`UNSUPPORTED_MEDIA_TYPE`) | `request.error.unsupportedMediaType` | This type of content isn't supported. Use a supported format and try again. |

### `session`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `50400` | `SessionNotFoundException` | 404 (`NOT_FOUND`) | `session.error.notFound` | That session couldn't be found. |
| `revoked` | `50401` | `SessionRevokedException` | 401 (`UNAUTHORIZED`) | `session.error.revoked` | Your session has expired or was ended. Log in again. |

### `role`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `50500` | `RoleNotFoundException` | 404 (`NOT_FOUND`) | `role.error.notFound` | That role couldn't be found. |
| `exist` | `50501` | `RoleExistException` | 409 (`CONFLICT`) | `role.error.exist` | A role with this name already exists. Choose a different name. |
| `forbidden` | `50502` | `RoleForbiddenException` | 403 (`FORBIDDEN`) | `role.error.forbidden` | Your role doesn't give you access to this. |
| `used` | `50503` | `RoleUsedException` | 409 (`CONFLICT`) | `role.error.used` | This role is still in use, so you can't delete it. |
| `rankForbidden` | `50504` | `RoleRankForbiddenException` | 403 (`FORBIDDEN`) | `role.error.rankForbidden` | Your role isn't high enough to act on this role. |
| `selfForbidden` | `50505` | `RoleSelfForbiddenException` | 403 (`FORBIDDEN`) | `role.error.selfForbidden` | You can't change your own role. |
| `immutable` | `50506` | `RoleImmutableException` | 400 (`BAD_REQUEST`) | `role.error.immutable` | This role is protected. You can't delete it or change its type. |
| `hasPolicies` | `50507` | `RoleHasPoliciesException` | 400 (`BAD_REQUEST`) | `role.error.hasPolicies` | This role still has policies. Remove them before you change its type to user. |

### `feature-flag`

The `module` field is `featureFlag`.

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `50600` | `FeatureFlagNotFoundException` | 404 (`NOT_FOUND`) | `featureFlag.error.notFound` | That feature flag couldn't be found. |
| `disabled` | `50601` | `FeatureFlagDisabledException` | 404 (`NOT_FOUND`) | `featureFlag.error.disabled` | This feature isn't available. |
| `invalidMetadata` | `50602` | `FeatureFlagInvalidMetadataException` | 400 (`BAD_REQUEST`) | `featureFlag.error.invalidMetadata` | The feature flag details aren't valid. Check them and try again. |
| `notConfigured` | `50603` | `FeatureFlagNotConfiguredException` | 500 (`INTERNAL_SERVER_ERROR`) | `featureFlag.error.notConfigured` | Something went wrong. Please try again later. |

### `api-key`

The `module` field is `apiKey`.

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `xApiKeyRequired` | `50700` | `ApiKeyXApiKeyRequiredException` | 401 (`UNAUTHORIZED`) | `apiKey.error.xApiKey.required` | An API key is required. Add yours and try again. |
| `xApiKeyInvalid` | `50701` | `ApiKeyXApiKeyInvalidException` | 401 (`UNAUTHORIZED`) | `apiKey.error.xApiKey.invalid` | This API key isn't valid. Check it and try again. |
| `xApiKeyForbidden` | `50702` | `ApiKeyXApiKeyForbiddenException` | 403 (`FORBIDDEN`) | `apiKey.error.xApiKey.forbidden` | You don't have permission to use this API key. |
| `expired` | `50703` | `ApiKeyExpiredException` | 400 (`BAD_REQUEST`) | `apiKey.error.expired` | This API key has expired. Create a new one to continue. |
| `notFound` | `50704` | `ApiKeyNotFoundException` | 404 (`NOT_FOUND`) | `apiKey.error.notFound` | That API key couldn't be found. Check it and try again. |
| `inactive` | `50705` | `ApiKeyInactiveException` | 400 (`BAD_REQUEST`) | `apiKey.error.inactive` | This API key is inactive. Use an active key instead. |
| `startAtNotFuture` | `50706` | `ApiKeyStartAtNotFutureException` | 400 (`BAD_REQUEST`) | `apiKey.error.startAtNotFuture` | The start date must be in the future. |
| `guardMissing` | `50707` | `ApiKeyGuardMissingException` | 401 (`UNAUTHORIZED`) | `apiKey.error.guardMissing` | Your API key couldn't be verified. Please try again later. |
| `endAtNotFuture` | `50708` | `ApiKeyEndAtNotFutureException` | 400 (`BAD_REQUEST`) | `apiKey.error.endAtNotFuture` | The end date must be in the future. |

### `auth`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `jwtAccessTokenInvalid` | `50800` | `AuthJwtAccessTokenInvalidException` | 401 (`UNAUTHORIZED`) | `auth.error.accessTokenUnauthorized` | You're not authorized. Log in and try again. |
| `jwtRefreshTokenInvalid` | `50801` | `AuthJwtRefreshTokenInvalidException` | 401 (`UNAUTHORIZED`) | `auth.error.refreshTokenUnauthorized` | Your login has expired. Log in again. |
| `socialGoogleRequired` | `50802` | `AuthSocialGoogleRequiredException` | 401 (`UNAUTHORIZED`) | `auth.error.socialGoogleRequired` | Your Google login couldn't be completed. Try again. |
| `socialGoogleInvalid` | `50803` | `AuthSocialGoogleInvalidException` | 401 (`UNAUTHORIZED`) | `auth.error.socialGoogleInvalid` | Your Google login couldn't be completed. Try again. |
| `socialGoogleNotConfigured` | `50804` | `AuthSocialGoogleNotConfiguredException` | 501 (`NOT_IMPLEMENTED`) | `auth.error.socialGoogleNotConfigured` | Google login isn't available right now. |
| `providerUnavailable` | `50805` | `AuthProviderUnavailableException` | 503 (`SERVICE_UNAVAILABLE`) | `auth.error.providerUnavailable` | The login provider is unavailable right now. Please try again shortly. |
| `jwtGuardMissing` | `50806` | `AuthJwtGuardMissingException` | 401 (`UNAUTHORIZED`) | `auth.error.jwtGuardMissing` | Your login couldn't be verified. Please log in again. |
| `passwordContextWord` | `50807` | `AuthPasswordContextWordException` | 400 (`BAD_REQUEST`) | `auth.error.passwordContextWord` | Your password can't contain the application name, your name, your username, or the name part of your email. |
| `passwordCommon` | `50808` | `AuthPasswordCommonException` | 400 (`BAD_REQUEST`) | `auth.error.passwordCommon` | This password is too common. Choose a different one. |
| `socialNonceInvalid` | `50809` | `AuthSocialNonceInvalidException` | 401 (`UNAUTHORIZED`) | `auth.error.socialNonceInvalid` | Your social login has expired or was already used. Start it again. |
| `socialGithubRequired` | `50810` | `AuthSocialGithubRequiredException` | 401 (`UNAUTHORIZED`) | `auth.error.socialGithubRequired` | Your GitHub login couldn't be completed. Try again. |
| `socialGithubInvalid` | `50811` | `AuthSocialGithubInvalidException` | 401 (`UNAUTHORIZED`) | `auth.error.socialGithubInvalid` | Your GitHub login couldn't be completed. Try again. |
| `socialGithubNotConfigured` | `50812` | `AuthSocialGithubNotConfiguredException` | 501 (`NOT_IMPLEMENTED`) | `auth.error.socialGithubNotConfigured` | GitHub login isn't available right now. |
| `socialGithubEmailUnverified` | `50813` | `AuthSocialGithubEmailUnverifiedException` | 401 (`UNAUTHORIZED`) | `auth.error.socialGithubEmailUnverified` | Your primary email on GitHub isn't verified. Verify it on GitHub, then log in again. |

### `country`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `50900` | `CountryNotFoundException` | 404 (`NOT_FOUND`) | `country.error.notFound` | That country couldn't be found. |

### `user`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `51000` | `UserNotFoundException` | 404 (`NOT_FOUND`) | `user.error.notFound` | That user couldn't be found. |
| `notSelf` | `51001` | `UserNotSelfException` | 400 (`BAD_REQUEST`) | `user.error.notSelf` | You can't do this on your own account. |
| `emailExist` | `51002` | `UserEmailExistException` | 409 (`CONFLICT`) | `user.error.emailExist` | An account with this email already exists. |
| `usernameExist` | `51003` | `UserUsernameExistException` | 409 (`CONFLICT`) | `user.error.usernameExist` | This username is taken. Try another one. |
| `mobileNumberNotFound` | `51004` | `UserMobileNumberNotFoundException` | 404 (`NOT_FOUND`) | `user.error.mobileNumberNotFound` | That mobile number couldn't be found. |
| `statusInvalid` | `51005` | `UserStatusInvalidException` | 400 (`BAD_REQUEST`) | `user.error.statusInvalid` | That status isn't valid for this user. |
| `blockedInvalid` | `51006` | `UserBlockedInvalidException` | 400 (`BAD_REQUEST`) | `user.error.blockedInvalid` | You can't do this because the account is blocked. |
| `inactiveForbidden` | `51007` | `UserInactiveForbiddenException` | 403 (`FORBIDDEN`) | `user.error.inactive` | This account isn't active. |
| `blockedForbidden` | `51008` | `UserBlockedForbiddenException` | 403 (`FORBIDDEN`) | `user.error.blocked` | Your account is blocked. Contact support if you think this is a mistake. |
| `passwordNotMatch` | `51009` | `UserPasswordNotMatchException` | 400 (`BAD_REQUEST`) | `user.error.passwordNotMatch` | The passwords don't match. |
| `passwordExpired` | `51010` | `UserPasswordExpiredException` | 403 (`FORBIDDEN`) | `user.error.passwordExpired` | Your password has expired. Reset it to continue. |
| `passwordAttemptMax` | `51011` | `UserPasswordAttemptMaxException` | 403 (`FORBIDDEN`) | `user.error.passwordAttemptMax` | Too many failed attempts. Try again later. |
| `mobileNumberInvalid` | `51012` | `UserMobileNumberInvalidException` | 400 (`BAD_REQUEST`) | `user.error.mobileNumberInvalid` | This mobile number isn't valid. |
| `usernameNotAllowed` | `51013` | `UserUsernameNotAllowedException` | 400 (`BAD_REQUEST`) | `user.error.usernameNotAllowed` | You can't use this username. Try another one. |
| `usernameContainBadWord` | `51014` | `UserUsernameContainBadWordException` | 400 (`BAD_REQUEST`) | `user.error.usernameContainBadWord` | This username contains words that aren't allowed. Try another one. |
| `emailNotVerified` | `51015` | `UserEmailNotVerifiedException` | 403 (`FORBIDDEN`) | `user.error.emailNotVerified` | Verify your email first, then try again. |
| `tokenInvalid` | `51016` | `UserTokenInvalidException` | 400 (`BAD_REQUEST`) | `user.error.verificationTokenInvalid` | This code or link is invalid or has expired. Request a new one. |
| `emailAlreadyVerified` | `51017` | `UserEmailAlreadyVerifiedException` | 400 (`BAD_REQUEST`) | `user.error.emailAlreadyVerified` | This email is already verified. |
| `mobileNumberExist` | `51018` | `UserMobileNumberExistException` | 409 (`CONFLICT`) | `user.error.mobileNumberExist` | This mobile number is already in use. |
| `accountNotFound` | `51019` | `UserAccountNotFoundException` | 401 (`UNAUTHORIZED`) | `user.error.accountNotFound` | The account for this session couldn't be found. Log in again. |
| `importEmailExist` | `51020` | `UserImportEmailExistException` | 409 (`CONFLICT`) | `user.error.importEmailExist` | Some of these emails already have accounts: {emails} |
| `importUsernameExist` | `51021` | `UserImportUsernameExistException` | 409 (`CONFLICT`) | `user.error.importUsernameExist` | Some of these usernames are already taken: {usernames} |
| `guardMissing` | `51022` | `UserGuardMissingException` | 401 (`UNAUTHORIZED`) | `user.error.guardMissing` | Your account couldn't be verified. Please log in again. |
| `photoKeyInvalid` | `51023` | `UserPhotoKeyInvalidException` | 400 (`BAD_REQUEST`) | `user.error.photoKeyInvalid` | This photo isn't yours. Upload your own photo and try again. |
| `photoSizeExceeded` | `51024` | `UserPhotoSizeExceededException` | 400 (`BAD_REQUEST`) | `user.error.photoSizeExceeded` | This photo is too large. Choose a smaller one. |
| `credentialInvalid` | `51025` | `UserCredentialInvalidException` | 401 (`UNAUTHORIZED`) | `user.error.credentialInvalid` | The email or password is incorrect. |
| `deleteSelfForbidden` | `51026` | `UserDeleteSelfForbiddenException` | 403 (`FORBIDDEN`) | `user.error.deleteSelfForbidden` | An admin account can't delete itself. |
| `reauthenticationOtpNotAllowed` | `51027` | `UserReauthenticationOtpNotAllowedException` | 400 (`BAD_REQUEST`) | `user.error.reauthenticationOtpNotAllowed` | Accounts with MFA can't use a one-time code. Confirm with your MFA method instead. |
| `reauthenticationOtpResendLimit` | `51028` | `UserReauthenticationOtpResendLimitException` | 429 (`TOO_MANY_REQUESTS`) | `user.error.reauthenticationOtpResendLimit` | A one-time code was sent a moment ago. Please wait before you ask for another. |
| `reauthenticationOtpRequired` | `51029` | `UserReauthenticationOtpRequiredException` | 400 (`BAD_REQUEST`) | `user.error.reauthenticationOtpRequired` | Enter the one-time code you received to continue. |
| `reauthenticationOtpInvalid` | `51030` | `UserReauthenticationOtpInvalidException` | 400 (`BAD_REQUEST`) | `user.error.reauthenticationOtpInvalid` | This one-time code is invalid or has expired. Request a new one. |
| `photoContentInvalid` | `51031` | `UserPhotoContentInvalidException` | 415 (`UNSUPPORTED_MEDIA_TYPE`) | `user.error.photoContentInvalid` | This file isn't a valid image. Choose another photo. |
| `mobileNumberAlreadyVerified` | `51032` | `UserMobileNumberAlreadyVerifiedException` | 400 (`BAD_REQUEST`) | `user.error.mobileNumberAlreadyVerified` | This mobile number is already verified. |
| `passwordNotSet` | `51033` | `UserPasswordNotSetException` | 400 (`BAD_REQUEST`) | `user.error.passwordNotSet` | Set a password before you turn on MFA. |
| `importKeyInvalid` | `51034` | `UserImportKeyInvalidException` | 400 (`BAD_REQUEST`) | `user.error.importKeyInvalid` | This import file isn't yours. Upload your own file and try again. |
| `importSizeExceeded` | `51035` | `UserImportSizeExceededException` | 400 (`BAD_REQUEST`) | `user.error.importSizeExceeded` | This import file is too large. Choose a smaller one. |
| `importContentInvalid` | `51036` | `UserImportContentInvalidException` | 415 (`UNSUPPORTED_MEDIA_TYPE`) | `user.error.importContentInvalid` | This file isn't a valid CSV. Choose another file. |

### `policy`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `forbidden` | `51100` | `PolicyForbiddenException` | 403 (`FORBIDDEN`) | `policy.error.forbidden` | You don't have permission to do this. |
| `notFound` | `51101` | `PolicyNotFoundException` | 404 (`NOT_FOUND`) | `policy.error.notFound` | That policy couldn't be found. |
| `exist` | `51102` | `PolicyExistException` | 409 (`CONFLICT`) | `policy.error.exist` | This role already has a policy for that subject. |
| `guardMissing` | `51103` | `PolicyGuardMissingException` | 403 (`FORBIDDEN`) | `policy.error.guardMissing` | Your permissions couldn't be verified. Please try again later. |
| `roleTypeInvalid` | `51104` | `PolicyRoleTypeInvalidException` | 400 (`BAD_REQUEST`) | `policy.error.roleTypeInvalid` | Policies can only be given to admin roles. |

### `notification`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `51200` | `NotificationNotFoundException` | 404 (`NOT_FOUND`) | `notification.error.notFound` | That notification couldn't be found. |
| `alreadyRead` | `51201` | `NotificationAlreadyReadException` | 409 (`CONFLICT`) | `notification.error.alreadyRead` | This notification is already marked as read. |
| `invalidChannel` | `51202` | `NotificationInvalidChannelException` | 400 (`BAD_REQUEST`) | `notification.error.invalidChannel` | That notification channel isn't valid. |
| `settingInvalid` | `51203` | `NotificationSettingInvalidException` | 400 (`BAD_REQUEST`) | `notification.error.settingInvalid` | That notification setting couldn't be updated. Check it and try again. |

### `device`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `51300` | `DeviceNotFoundException` | 404 (`NOT_FOUND`) | `device.error.notFound` | That device couldn't be found. |

### `aws`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `unavailable` | `51400` | `AwsUnavailableException` | 503 (`SERVICE_UNAVAILABLE`) | `aws.error.unavailable` | Something went wrong. Please try again later. |

### `term-policy`

The `module` field is `termPolicy`.

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `51500` | `TermPolicyNotFoundException` | 404 (`NOT_FOUND`) | `termPolicy.error.notFound` | That term policy couldn't be found. |
| `exist` | `51501` | `TermPolicyExistException` | 409 (`CONFLICT`) | `termPolicy.error.exist` | A term policy with this name already exists. Choose another name. |
| `alreadyAccepted` | `51502` | `TermPolicyAlreadyAcceptedException` | 400 (`BAD_REQUEST`) | `termPolicy.error.alreadyAccepted` | You've already accepted this term policy. |
| `requiredInvalid` | `51503` | `TermPolicyRequiredInvalidException` | 403 (`FORBIDDEN`) | `termPolicy.error.requiredInvalid` | Accept the latest terms and policies to continue. |
| `statusInvalid` | `51504` | `TermPolicyStatusInvalidException` | 400 (`BAD_REQUEST`) | `termPolicy.error.statusInvalid` | This term policy's status doesn't allow this action. |
| `contentNotFound` | `51505` | `TermPolicyContentNotFoundException` | 404 (`NOT_FOUND`) | `termPolicy.error.contentNotFound` | That term policy content couldn't be found. |
| `contentExist` | `51506` | `TermPolicyContentExistException` | 409 (`CONFLICT`) | `termPolicy.error.contentExist` | This content is already in the term policy. |
| `contentEmpty` | `51507` | `TermPolicyContentEmptyException` | 400 (`BAD_REQUEST`) | `termPolicy.error.contentEmpty` | Add content to the term policy first. |
| `contentInvalid` | `51508` | `TermPolicyContentInvalidException` | 500 (`INTERNAL_SERVER_ERROR`) | `termPolicy.error.contentInvalid` | Something went wrong with the term policy. Please try again later. |
| `requiredNotPublished` | `51509` | `TermPolicyRequiredNotPublishedException` | 500 (`INTERNAL_SERVER_ERROR`) | `termPolicy.error.requiredNotPublished` | A required term policy isn't published yet. Please try again later. |
| `contentSizeExceeded` | `51510` | `TermPolicyContentSizeExceededException` | 400 (`BAD_REQUEST`) | `termPolicy.error.contentSizeExceeded` | The term policy content is too large. Upload a smaller file. |
| `contentKeyInvalid` | `51511` | `TermPolicyContentKeyInvalidException` | 400 (`BAD_REQUEST`) | `termPolicy.error.contentKeyInvalid` | The uploaded file isn't in the right place or wasn't uploaded. Upload it again and try once more. |
| `contentTypeInvalid` | `51512` | `TermPolicyContentTypeInvalidException` | 415 (`UNSUPPORTED_MEDIA_TYPE`) | `termPolicy.error.contentTypeInvalid` | The term policy content must be a text template. |

### `workspace`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `51600` | `WorkspaceNotFoundException` | 404 (`NOT_FOUND`) | `workspace.error.notFound` | That workspace couldn't be found. |
| `memberForbidden` | `51601` | `WorkspaceMemberForbiddenException` | 403 (`FORBIDDEN`) | `workspace.error.memberForbidden` | You're not a member of this workspace. |
| `roleForbidden` | `51602` | `WorkspaceRoleForbiddenException` | 403 (`FORBIDDEN`) | `workspace.error.roleForbidden` | Your role in this workspace doesn't allow this. |
| `inviteInvalid` | `51603` | `WorkspaceInviteInvalidException` | 400 (`BAD_REQUEST`) | `workspace.error.inviteInvalid` | This invite link isn't valid or has expired. Ask for a new invite. |
| `capReached` | `51604` | `WorkspaceCapReachedException` | 400 (`BAD_REQUEST`) | `workspace.error.capReached` | You've reached the maximum number of workspaces you can own. |
| `slugAlreadyExists` | `51605` | `WorkspaceSlugAlreadyExistsException` | 400 (`BAD_REQUEST`) | `workspace.error.slugAlreadyExists` | This workspace slug is taken. Choose another one. |
| `memberNotFound` | `51606` | `WorkspaceMemberNotFoundException` | 404 (`NOT_FOUND`) | `workspace.error.memberNotFound` | That workspace member couldn't be found. |
| `lastOwner` | `51607` | `WorkspaceLastOwnerException` | 400 (`BAD_REQUEST`) | `workspace.error.lastOwner` | You're the last owner. Transfer ownership before you leave. |
| `memberPeerForbidden` | `51608` | `WorkspaceMemberPeerForbiddenException` | 403 (`FORBIDDEN`) | `workspace.error.memberPeerForbidden` | You can't do this to this member. |
| `inviteDuplicate` | `51609` | `WorkspaceInviteDuplicateException` | 400 (`BAD_REQUEST`) | `workspace.error.inviteDuplicate` | This email already has a pending invite to this workspace. |
| `inviteProjectMismatch` | `51610` | `WorkspaceInviteProjectMismatchException` | 400 (`BAD_REQUEST`) | `workspace.error.inviteProjectMismatch` | This project isn't part of the workspace. Choose a project from this workspace. |
| `inviteRoleRequired` | `51611` | `WorkspaceInviteRoleRequiredException` | 400 (`BAD_REQUEST`) | `workspace.error.inviteRoleRequired` | Choose a project role when you invite someone to a project, and leave it out when there's no project. |
| `inviteNotFound` | `51612` | `WorkspaceInviteNotFoundException` | 404 (`NOT_FOUND`) | `workspace.error.inviteNotFound` | That invite couldn't be found. |
| `inviteAlreadyProcessed` | `51613` | `WorkspaceInviteAlreadyProcessedException` | 409 (`CONFLICT`) | `workspace.error.inviteAlreadyProcessed` | This invite has already been handled. |
| `notPublic` | `51614` | `WorkspaceNotPublicException` | 400 (`BAD_REQUEST`) | `workspace.error.notPublic` | This workspace doesn't accept requests to join. Ask a member for an invite. |
| `joinRequestAlreadyMember` | `51615` | `WorkspaceJoinRequestAlreadyMemberException` | 400 (`BAD_REQUEST`) | `workspace.error.joinRequestAlreadyMember` | You're already a member of this workspace. |
| `joinRequestDuplicate` | `51616` | `WorkspaceJoinRequestDuplicateException` | 400 (`BAD_REQUEST`) | `workspace.error.joinRequestDuplicate` | You already have a pending request to join this workspace. |
| `joinRequestNotFound` | `51617` | `WorkspaceJoinRequestNotFoundException` | 404 (`NOT_FOUND`) | `workspace.error.joinRequestNotFound` | That join request couldn't be found. |
| `joinRequestAlreadyProcessed` | `51618` | `WorkspaceJoinRequestAlreadyProcessedException` | 400 (`BAD_REQUEST`) | `workspace.error.joinRequestAlreadyProcessed` | This join request has already been handled. |
| `selfTransfer` | `51619` | `WorkspaceSelfTransferException` | 400 (`BAD_REQUEST`) | `workspace.error.selfTransfer` | You can't transfer ownership to yourself. Choose another member. |
| `slugInvalid` | `51620` | `WorkspaceSlugInvalidException` | 400 (`BAD_REQUEST`) | `workspace.error.slugInvalid` | This slug isn't allowed. Use lowercase letters, numbers, and hyphens, and keep it within the length limit. |
| `headerMissing` | `51621` | `WorkspaceHeaderMissingException` | 400 (`BAD_REQUEST`) | `workspace.error.headerMissing` | Choose a workspace and try again. |
| `guardMissing` | `51622` | `WorkspaceGuardMissingException` | 403 (`FORBIDDEN`) | `workspace.error.guardMissing` | Your workspace couldn't be verified. Please try again later. |
| `memberAlreadyExists` | `51623` | `WorkspaceMemberAlreadyExistsException` | 400 (`BAD_REQUEST`) | `workspace.error.memberAlreadyExists` | This user is already a member of this workspace. |
| `ownerTransferRequired` | `51624` | `WorkspaceOwnerTransferRequiredException` | 400 (`BAD_REQUEST`) | `workspace.error.ownerTransferRequired` | You own a workspace that has other members. Transfer its ownership before you delete your own account. |
| `transferTargetInactive` | `51625` | `WorkspaceTransferTargetInactiveException` | 400 (`BAD_REQUEST`) | `workspace.error.transferTargetInactive` | You can transfer ownership only to a member with an active account. |
| `inviteReferenceExist` | `51626` | `WorkspaceInviteReferenceExistException` | 409 (`CONFLICT`) | `workspace.error.inviteReferenceExist` | Your invite couldn't be created. Please try again. |
| `personalForbidden` | `51627` | `WorkspacePersonalForbiddenException` | 403 (`FORBIDDEN`) | `workspace.error.personalForbidden` | You can't leave, transfer, or delete a personal workspace. |
| `personalMembersRemain` | `51628` | `WorkspacePersonalMembersRemainException` | 400 (`BAD_REQUEST`) | `workspace.error.personalMembersRemain` | Your personal workspace still has other members. Remove them before you delete your own account. |

### `project`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `notFound` | `51700` | `ProjectNotFoundException` | 404 (`NOT_FOUND`) | `project.error.notFound` | That project couldn't be found. |
| `memberForbidden` | `51701` | `ProjectMemberForbiddenException` | 403 (`FORBIDDEN`) | `project.error.memberForbidden` | You're not a member of this project. |
| `roleForbidden` | `51702` | `ProjectRoleForbiddenException` | 403 (`FORBIDDEN`) | `project.error.roleForbidden` | Your role in this project doesn't allow this. |
| `memberPeerForbidden` | `51703` | `ProjectMemberPeerForbiddenException` | 403 (`FORBIDDEN`) | `project.error.memberPeerForbidden` | You can't do this to this member. |
| `memberNotFound` | `51704` | `ProjectMemberNotFoundException` | 404 (`NOT_FOUND`) | `project.error.memberNotFound` | That project member couldn't be found. |
| `memberAlreadyAssigned` | `51705` | `ProjectMemberAlreadyAssignedException` | 400 (`BAD_REQUEST`) | `project.error.memberAlreadyAssigned` | This user is already assigned to the project. |
| `slugAlreadyExists` | `51706` | `ProjectSlugAlreadyExistsException` | 400 (`BAD_REQUEST`) | `project.error.slugAlreadyExists` | This project slug is taken in this workspace. Choose another one. |
| `slugInvalid` | `51707` | `ProjectSlugInvalidException` | 400 (`BAD_REQUEST`) | `project.error.slugInvalid` | This slug isn't allowed. Use lowercase letters, numbers, and hyphens, and keep it within the length limit. |

### `storage`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `unavailable` | `51800` | `StorageUnavailableException` | 503 (`SERVICE_UNAVAILABLE`) | `storage.error.unavailable` | Something went wrong. Please try again later. |
| `keyInvalid` | `51801` | `StorageKeyInvalidException` | 400 (`BAD_REQUEST`) | `storage.error.keyInvalid` | Something went wrong with your file. Please try again later. |
| `sizeInvalid` | `51802` | `StorageSizeInvalidException` | 422 (`UNPROCESSABLE_ENTITY`) | `storage.error.sizeInvalid` | This file's size isn't valid. Check the file and try again. |
| `multipartPartSizeInvalid` | `51803` | `StorageMultipartPartSizeInvalidException` | 422 (`UNPROCESSABLE_ENTITY`) | `storage.error.multipartPartSizeInvalid` | Something went wrong with your file. Please try again later. |
| `multipartPartCountExceeded` | `51804` | `StorageMultipartPartCountExceededException` | 422 (`UNPROCESSABLE_ENTITY`) | `storage.error.multipartPartCountExceeded` | Something went wrong with your file. Please try again later. |
| `multipartPartNumberInvalid` | `51805` | `StorageMultipartPartNumberInvalidException` | 422 (`UNPROCESSABLE_ENTITY`) | `storage.error.multipartPartNumberInvalid` | Something went wrong with your file. Please try again later. |
| `multipartPartsInvalid` | `51806` | `StorageMultipartPartsInvalidException` | 422 (`UNPROCESSABLE_ENTITY`) | `storage.error.multipartPartsInvalid` | Something went wrong with your file. Please try again later. |

### `response`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `serialization` | `51900` | `ResponseSerializationException` | 500 (`INTERNAL_SERVER_ERROR`) | `response.error.serialization` | Something went wrong. Please try again later. |
| `paginationShapeInvalid` | `51901` | `ResponsePaginationShapeInvalidException` | 500 (`INTERNAL_SERVER_ERROR`) | `response.error.paginationShapeInvalid` | Something went wrong. Please try again later. |
| `paginationTypeInvalid` | `51902` | `ResponsePaginationTypeInvalidException` | 500 (`INTERNAL_SERVER_ERROR`) | `response.error.paginationTypeInvalid` | Something went wrong. Please try again later. |
| `fileDataInvalid` | `51903` | `ResponseFileDataInvalidException` | 500 (`INTERNAL_SERVER_ERROR`) | `response.error.fileDataInvalid` | Something went wrong. Please try again later. |

### `activity-log`

The `module` field is `activityLog`.

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `contractInvalid` | `52000` | `ActivityLogContractInvalidException` | 500 (`INTERNAL_SERVER_ERROR`) | `activityLog.error.contractInvalid` | Something went wrong. Please try again later. |

### `analytic`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `invalidDateRange` | `52100` | `AnalyticInvalidDateRangeException` | 400 (`BAD_REQUEST`) | `analytic.error.invalidDateRange` | The start date must be before the end date, and the range can't be longer than the maximum allowed. Adjust the dates and try again. |

### `helper`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `decryptFailed` | `52200` | `HelperDecryptFailedException` | 500 (`INTERNAL_SERVER_ERROR`) | `helper.error.decryptFailed` | Something went wrong. Please try again later. |
| `encryptionSecretInvalid` | `52201` | `HelperEncryptionSecretInvalidException` | 500 (`INTERNAL_SERVER_ERROR`) | `helper.error.encryptionSecretInvalid` | Something went wrong. Please try again later. |
| `patternTokenMissing` | `52202` | `HelperPatternTokenMissingException` | 500 (`INTERNAL_SERVER_ERROR`) | `helper.error.patternTokenMissing` | Something went wrong. Please try again later. |

### `redis`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `unavailable` | `52400` | `RedisUnavailableException` | 503 (`SERVICE_UNAVAILABLE`) | `redis.error.unavailable` | Something went wrong. Please try again later. |

### `mfa`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `invalid` | `52600` | `MfaInvalidException` | 401 (`UNAUTHORIZED`) | `mfa.error.invalid` | This code isn't valid. Check it and try again. |
| `challengeInvalid` | `52601` | `MfaChallengeInvalidException` | 401 (`UNAUTHORIZED`) | `mfa.error.challengeInvalid` | Your MFA check has expired or isn't valid. Start again. |
| `notEnabled` | `52602` | `MfaNotEnabledException` | 400 (`BAD_REQUEST`) | `mfa.error.notEnabled` | MFA isn't enabled for your account. |
| `attemptMax` | `52603` | `MfaAttemptMaxException` | 403 (`FORBIDDEN`) | `mfa.error.attemptMax` | You've tried too many times. Please wait and try again later. |
| `methodRequired` | `52604` | `MfaMethodRequiredException` | 400 (`BAD_REQUEST`) | `mfa.error.methodRequired` | Choose an MFA method to continue. |
| `methodUnavailable` | `52605` | `MfaMethodUnavailableException` | 400 (`BAD_REQUEST`) | `mfa.error.methodUnavailable` | This MFA method isn't available for your account. Choose another one. |
| `totpAlreadyEnabled` | `52606` | `MfaTotpAlreadyEnabledException` | 400 (`BAD_REQUEST`) | `mfa.error.totpAlreadyEnabled` | Your authenticator app is already enabled. |
| `totpNotEnabled` | `52607` | `MfaTotpNotEnabledException` | 400 (`BAD_REQUEST`) | `mfa.error.totpNotEnabled` | Your account has no authenticator app enabled. |
| `totpSetupRequired` | `52608` | `MfaTotpSetupRequiredException` | 400 (`BAD_REQUEST`) | `mfa.error.totpSetupRequired` | Start your authenticator app setup before you confirm the code. |
| `totpSecretUnavailable` | `52609` | `MfaTotpSecretUnavailableException` | 409 (`CONFLICT`) | `mfa.error.totpSecretUnavailable` | Authenticator codes can't be checked for your account. Log in with a backup code, then set up your authenticator app again using another backup code. |
| `passkeyInvalid` | `52610` | `MfaPasskeyInvalidException` | 401 (`UNAUTHORIZED`) | `mfa.error.passkeyInvalid` | Your passkey couldn't be verified. Try again. |
| `passkeyLimit` | `52611` | `MfaPasskeyLimitException` | 400 (`BAD_REQUEST`) | `mfa.error.passkeyLimit` | You've reached the passkey limit. Delete one before you add another. |
| `passkeyAlreadyRegistered` | `52612` | `MfaPasskeyAlreadyRegisteredException` | 409 (`CONFLICT`) | `mfa.error.passkeyAlreadyRegistered` | This passkey is already registered. |
| `passkeyNotFound` | `52613` | `MfaPasskeyNotFoundException` | 404 (`NOT_FOUND`) | `mfa.error.passkeyNotFound` | That passkey couldn't be found. |

### `password-history`

The `module` field is `passwordHistory`.

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `mustNew` | `52700` | `PasswordHistoryMustNewException` | 400 (`BAD_REQUEST`) | `passwordHistory.error.mustNew` | Choose a password you haven't used in the last {period} days. |

### `database`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `unavailable` | `52800` | `DatabaseUnavailableException` | 503 (`SERVICE_UNAVAILABLE`) | `database.error.unavailable` | Something went wrong. Please try again later. |

### `firebase`

| Member | Code | Exception | HTTP status | Message path | Message |
| --- | --- | --- | --- | --- | --- |
| `unavailable` | `52900` | `FirebaseUnavailableException` | 503 (`SERVICE_UNAVAILABLE`) | `firebase.error.unavailable` | Something went wrong. Please try again later. |

<!-- REFERENCES -->

[ref-doc-guide-status-code]: ../guides/status-code.md
[ref-doc-error-handling]: ../concepts/error-handling.md
[ref-doc-http-contract]: http-contract.md
[ref-doc-dependencies]: ../concepts/dependencies.md
[ref-doc-i18n]: ../concepts/i18n.md
