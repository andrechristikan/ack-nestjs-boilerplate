/** @public */
export const StorageObjectKeyRegex = /^[A-Za-z0-9_./-]+$/;

/** @public */
export const StorageObjectKeyStructureInvalidRegex =
    /^\/|\/$|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/;

/** @public */
export const StorageObjectKeyMaxLength = 1024;

/** @public */
export const StorageMultipartMinPartSizeInBytes = 5 * 1024 * 1024;

/** @public */
export const StorageMultipartMaxPartCount = 10000;

/** @public */
export const StorageThrottlingErrorCodes: ReadonlySet<string> = new Set([
    'SlowDown',
    'Throttling',
    'TooManyRequests',
]);
