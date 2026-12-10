/** @public */
export enum EnumStorageDriver {
    local = 'local',
    s3 = 's3',
}

/** @public */
export enum EnumStorageConfirmStatus {
    confirmed = 'confirmed',
}

/** @public */
export enum EnumStorageConfirmRefusal {
    missing = 'missing',
    empty = 'empty',
    tooLarge = 'tooLarge',
    invalidContent = 'invalidContent',
}
