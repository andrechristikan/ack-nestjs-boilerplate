/** @public */
export enum EnumFeatureFlagKey {
    loginWithGoogle = 'loginWithGoogle',
    loginWithGithub = 'loginWithGithub',
    loginWithCredential = 'loginWithCredential',
    loginWithPasskey = 'loginWithPasskey',
    signUp = 'signUp',
    changePassword = 'changePassword',
    workspace = 'workspace',
    mfa = 'mfa',
    mobileNumber = 'mobileNumber',
}

/** @public */
export enum EnumFeatureFlagMetadataKey {
    signUpAllowed = 'signUpAllowed',
    forgotAllowed = 'forgotAllowed',
    invitationAllowed = 'invitationAllowed',
    joinRequestAllowed = 'joinRequestAllowed',
    totpAllowed = 'totpAllowed',
    passkeyAllowed = 'passkeyAllowed',
    maxWorkspacesPerUser = 'maxWorkspacesPerUser',
    inviteExpiresInDays = 'inviteExpiresInDays',
    joinRequestExpiresInDays = 'joinRequestExpiresInDays',
    passkeyMaxPerUser = 'passkeyMaxPerUser',
    mfaMaxAttempts = 'mfaMaxAttempts',
    mfaLockDurationInMinutes = 'mfaLockDurationInMinutes',
    passwordMaxAttempts = 'passwordMaxAttempts',
    passwordLockDurationInMinutes = 'passwordLockDurationInMinutes',
    mobileNumberMaxPerUser = 'mobileNumberMaxPerUser',
}

/** @public */
export enum EnumFeatureFlagOrderBy {
    latest = 'latest',
    key = 'key',
}
