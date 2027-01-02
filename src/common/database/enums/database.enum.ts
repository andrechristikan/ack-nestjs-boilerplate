/** @public */
export enum EnumDatabaseAuditField {
    createdBy = 'createdBy',
    updatedBy = 'updatedBy',
}

/** @public */
export enum EnumDatabaseExtensionName {
    unavailable = 'unavailable',
    auditActor = 'auditActor',
}

/** @public */
export enum EnumDatabasePrismaErrorCode {
    uniqueConstraint = 'P2002',
    recordNotFound = 'P2025',
    rawQueryFailed = 'P2010',
}
