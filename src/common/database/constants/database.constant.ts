/** @public */
export const DatabaseClient = Symbol('DatabaseClient');

/** @public */
export const DatabaseQueryTargetRegex = /^db\.(\w+)\.(\w+)\(/;

/**
 * The text Prisma's MongoDB query engine puts in a server-selection failure; with another text, a MongoDB outage is not answered as `DatabaseUnavailableException`.
 *
 * @public
 */
export const DatabaseServerSelectionTimeoutMessage = 'Server selection timeout';

/** @public */
export const DatabaseUrlCensoredValue = '***';

/** @public */
export const DatabaseMongoIdRegex = /^[0-9a-fA-F]+$/;
