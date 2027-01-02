/** @public */
export enum EnumRequestTimezone {
    asiaJakarta = 'Asia/Jakarta',
}

/** @public */
export enum EnumRequestThrottleRoute {
    strict = 'strict',
    moderate = 'moderate',
    relaxed = 'relaxed',
}

/** @public */
export enum EnumRequestThrottleName {
    default = 'default',
    user = 'user',
    route = 'route',
}

/** @public */
export enum EnumRequestContentType {
    json = 'application/json',
    formUrlEncoded = 'application/x-www-form-urlencoded',
    octetStream = 'application/octet-stream',
}

/** @public */
export enum EnumRequestHeader {
    customLang = 'x-custom-lang',
    correlationId = 'x-correlation-id',
    id = 'x-request-id',
    anonymousId = 'x-anonymous-id',
    apiKey = 'x-api-key',
    workspaceId = 'x-workspace-id',
    authorization = 'authorization',
    accept = 'accept',
    acceptLanguage = 'accept-language',
    contentLanguage = 'content-language',
    contentType = 'content-type',
    requestedWith = 'x-requested-with',
    userAgent = 'user-agent',
    cookie = 'cookie',
    referer = 'referer',
    sentryTrace = 'sentry-trace',
    baggage = 'baggage',
}
