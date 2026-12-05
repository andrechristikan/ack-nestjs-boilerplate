import { HttpStatus } from '@nestjs/common';
import type { IDocResponseEntry } from '@common/doc/interfaces/doc.interface';
import { EnumAuthStatusCodeError } from '@modules/auth/enums/auth.status-code.enum';
import { EnumSessionStatusCodeError } from '@modules/session/enums/session.status-code.enum';

/** @public */
export const AuthJwtAccessGuardKey = 'AuthJwtAccessGuardKey';

/** @public */
export const AuthJwtRefreshGuardKey = 'AuthJwtRefreshGuardKey';

/** @public */
export const AuthJwtAccessDocSecurityName = 'accessToken';

/** @public */
export const AuthJwtRefreshDocSecurityName = 'refreshToken';

/** @public */
export const AuthJwtAccessContextStoreKey = 'AuthJwtAccessContextStoreKey';

/** @public */
export const AuthJwtRefreshContextStoreKey = 'AuthJwtRefreshContextStoreKey';

/** @public */
export const AuthSocialContextStoreKey = 'AuthSocialContextStoreKey';

/** @public */
export const AuthProviderNetworkErrorCodes: ReadonlySet<string> = new Set([
    'ECONNREFUSED',
    'ECONNRESET',
    'ENOTFOUND',
    'ETIMEDOUT',
    'EAI_AGAIN',
    'EHOSTUNREACH',
    'ENETUNREACH',
]);

/** @public */
export const AuthJwksErrorName = 'JwksError';

/** @public */
export const AuthGoogleCertificateErrorPrefix =
    'Failed to retrieve verification certificates';

/** @public */
export const AuthHeaderName = 'Authorization';

/** @public */
export const AuthBearerScheme = 'Bearer';

/** @public */
export const AuthBasicScheme = 'Basic';

/** @public */
export const AuthJwtAccessProtectedDocErrors: IDocResponseEntry[] = [
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.jwtAccessTokenInvalid,
        messagePath: 'auth.error.accessTokenUnauthorized',
    },
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumSessionStatusCodeError.revoked,
        messagePath: 'session.error.revoked',
    },
    {
        httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
        statusCode: EnumAuthStatusCodeError.providerUnavailable,
        messagePath: 'auth.error.providerUnavailable',
    },
];

/** @public */
export const AuthJwtRefreshProtectedDocErrors: IDocResponseEntry[] = [
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.jwtRefreshTokenInvalid,
        messagePath: 'auth.error.refreshTokenUnauthorized',
    },
    {
        httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
        statusCode: EnumAuthStatusCodeError.providerUnavailable,
        messagePath: 'auth.error.providerUnavailable',
    },
];

/** @public */
export const AuthSocialGoogleProtectedDocErrors: IDocResponseEntry[] = [
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.socialGoogleInvalid,
        messagePath: 'auth.error.socialGoogleInvalid',
    },
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.socialGoogleRequired,
        messagePath: 'auth.error.socialGoogleRequired',
    },
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.socialNonceInvalid,
        messagePath: 'auth.error.socialNonceInvalid',
    },
    {
        httpStatus: HttpStatus.NOT_IMPLEMENTED,
        statusCode: EnumAuthStatusCodeError.socialGoogleNotConfigured,
        messagePath: 'auth.error.socialGoogleNotConfigured',
    },
    {
        httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
        statusCode: EnumAuthStatusCodeError.providerUnavailable,
        messagePath: 'auth.error.providerUnavailable',
    },
];

/** @public */
export const AuthSocialGithubProtectedDocErrors: IDocResponseEntry[] = [
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.socialGithubInvalid,
        messagePath: 'auth.error.socialGithubInvalid',
    },
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.socialGithubEmailUnverified,
        messagePath: 'auth.error.socialGithubEmailUnverified',
    },
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.socialGithubRequired,
        messagePath: 'auth.error.socialGithubRequired',
    },
    {
        httpStatus: HttpStatus.UNAUTHORIZED,
        statusCode: EnumAuthStatusCodeError.socialNonceInvalid,
        messagePath: 'auth.error.socialNonceInvalid',
    },
    {
        httpStatus: HttpStatus.NOT_IMPLEMENTED,
        statusCode: EnumAuthStatusCodeError.socialGithubNotConfigured,
        messagePath: 'auth.error.socialGithubNotConfigured',
    },
    {
        httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
        statusCode: EnumAuthStatusCodeError.providerUnavailable,
        messagePath: 'auth.error.providerUnavailable',
    },
];

/** @public */
export const AuthSocialGithubTokenUrl =
    'https://github.com/login/oauth/access_token';

/** @public */
export const AuthSocialGithubUserUrl = 'https://api.github.com/user';

/** @public */
export const AuthSocialGithubUserEmailsUrl =
    'https://api.github.com/user/emails';

/** @public */
export const AuthSocialGithubGrantUrlPattern =
    'https://api.github.com/applications/{clientId}/grant';

/** @public */
export const AuthSocialGithubApiVersion = '2026-03-10';

/** @public */
export const AuthSocialGithubApiVersionHeaderName = 'X-GitHub-Api-Version';

/** @public */
export const AuthSocialGithubRetryAfterHeaderName = 'retry-after';

/** @public */
export const AuthSocialGithubRateLimitRemainingHeaderName =
    'x-ratelimit-remaining';

/** @public */
export const AuthSocialGithubRateLimitExhaustedRemaining = '0';

/** @public */
export const AuthSocialGithubClientErrorCodes: ReadonlySet<string> = new Set([
    'bad_verification_code',
    'redirect_uri_mismatch',
]);

/** @public */
export const AuthSocialGithubJsonMediaType = 'application/json';

/** @public */
export const AuthSocialGithubApiMediaType = 'application/vnd.github+json';

/** @public */
export const AuthSocialGithubEmailUnverifiedErrorCode = 'unverified_user_email';

/** @public */
export const AuthSocialGoogleTokenUrl = 'https://oauth2.googleapis.com/token';

/** @public */
export const AuthSocialGoogleRevokeUrl = 'https://oauth2.googleapis.com/revoke';

/** @public */
export const AuthSocialGoogleClientErrorCodes: ReadonlySet<string> = new Set([
    'invalid_grant',
    'redirect_uri_mismatch',
]);

/** @public */
export const AuthSocialAuthorizationCodeGrantType = 'authorization_code';

/** @public */
export const AuthSocialCodeVerifierRegex = /^[A-Za-z0-9\-._~]+$/;

/** @public */
export const AuthPasswordContextWordSeparatorRegex = /[^\p{L}\p{N}]+/u;
