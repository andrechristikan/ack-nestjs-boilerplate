/** @public */
export enum EnumDatabaseAuditField {
    createdBy = 'createdBy',
    updatedBy = 'updatedBy',
}

/** @public */
export enum EnumDatabasePrismaErrorCode {
    uniqueConstraint = 'P2002',
    recordNotFound = 'P2025',
    rawQueryFailed = 'P2010',
    serverUnreachable = 'P1001',
    serverTimeout = 'P1002',
    operationTimeout = 'P1008',
    connectionClosed = 'P1017',
    poolTimeout = 'P2024',
}
