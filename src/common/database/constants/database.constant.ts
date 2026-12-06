/** @public */
export const DatabaseClient = Symbol('DatabaseClient');

/** @public */
export const DatabaseQueryTargetRegex = /^db\.(\w+)\.(\w+)\(/;

/** @public */
export const DatabaseServerSelectionTimeoutMessage = 'Server selection timeout';

/** @public */
export const DatabaseUrlCensoredValue = '***';

/** @public */
export const DatabaseMongoIdRegex = /^[0-9a-fA-F]+$/;
