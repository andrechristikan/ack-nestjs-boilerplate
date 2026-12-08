import { EnumDatabasePrismaErrorCode } from '@common/database/enums/database.enum';

/** @public */
export const DatabaseClient = Symbol('DatabaseClient');

/** @public */
export const DatabaseQueryTargetRegex = /^db\.(\w+)\.(\w+)\(/;

/** @public */
export const DatabaseUnavailableCodes: ReadonlySet<string> = new Set<string>([
    EnumDatabasePrismaErrorCode.serverUnreachable,
    EnumDatabasePrismaErrorCode.serverTimeout,
    EnumDatabasePrismaErrorCode.operationTimeout,
    EnumDatabasePrismaErrorCode.connectionClosed,
    EnumDatabasePrismaErrorCode.poolTimeout,
]);

/** @public */
export const DatabaseUnavailableMessages: readonly string[] = [
    "Can't reach database server",
    'Timed out fetching a new connection',
];

/** @public */
export const DatabaseUrlCensoredValue = '***';
