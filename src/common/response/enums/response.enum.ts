/** @public */
export enum EnumResponseHeader {
    timestamp = 'x-timestamp',
    timezone = 'x-timezone',
    version = 'x-version',
    repoVersion = 'x-repo-version',
    cacheControl = 'cache-control',
    contentLength = 'content-length',
    contentDisposition = 'content-disposition',
    rateLimitLimit = 'x-ratelimit-limit',
    rateLimitRemaining = 'x-ratelimit-remaining',
    rateLimitReset = 'x-ratelimit-reset',
    responseTime = 'x-response-time',
    retryAfter = 'retry-after',
    setCookie = 'set-cookie',
}
