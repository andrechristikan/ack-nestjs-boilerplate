/** @public */
export enum EnumUserQueue {
    user = 'user',
    userAuth = 'userAuth',
}

/** @public */
export enum EnumUserCreateWorkspaceContextType {
    personal = 'personal',
    invite = 'invite',
}

/** @public */
export enum EnumUserProcess {
    deletePhoto = 'deletePhoto',
    deleteImport = 'deleteImport',
    importByAdmin = 'importByAdmin',
    exportByAdmin = 'exportByAdmin',
    deleteSelf = 'deleteSelf',
    revokeSocialToken = 'revokeSocialToken',
}

/** @public */
export enum EnumUserAuthProcess {
    purgeExpired = 'purgeExpired',
}

/** @public */
export enum EnumUserOrderBy {
    latest = 'latest',
    name = 'name',
}

/** @public */
export enum EnumUserSocialCursorOrderBy {
    latest = 'latest',
}

/** @public */
export enum EnumUserEncryptionPurpose {
    import = 'user.import',
    socialToken = 'user.social.token',
}
