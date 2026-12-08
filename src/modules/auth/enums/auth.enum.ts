/** @public */
export enum EnumAuthScheme {
    bearer = 'Bearer',
    basic = 'Basic',
}

/** @public */
export enum EnumAuthHeader {
    authorization = 'Authorization',
    githubApiVersion = 'X-GitHub-Api-Version',
    githubRetryAfter = 'retry-after',
    githubRateLimitRemaining = 'x-ratelimit-remaining',
}

/** @public */
export enum EnumAuthSocialUrl {
    githubToken = 'https://github.com/login/oauth/access_token',
    githubUser = 'https://api.github.com/user',
    githubUserEmails = 'https://api.github.com/user/emails',
    googleToken = 'https://oauth2.googleapis.com/token',
    googleRevoke = 'https://oauth2.googleapis.com/revoke',
}

/** @public */
export enum EnumAuthDocSecurityName {
    jwtAccess = 'accessToken',
    jwtRefresh = 'refreshToken',
}
