import type { AppBaseException } from '@app/exceptions/app.base.exception';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import type { EnumFeatureFlagKey } from '@modules/feature-flag/enums/feature-flag.enum';
import type { IOutboxEffect } from '@common/outbox/interfaces/outbox.interface';
import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import type { IStorageAssetView } from '@common/storage/interfaces/storage.interface';
import {
    EnumActivityLogAction,
    EnumPasswordHistoryType,
    EnumProjectMemberRole,
    EnumTermPolicyType,
    EnumUserGender,
    EnumUserLoginFrom,
    EnumUserLoginWith,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumUserSocialProvider,
    EnumUserStatus,
    EnumVerificationType,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/server';
import type { EnumMfaMethod } from '@modules/mfa/enums/mfa.enum';
import type { IMfaReauthenticationInput } from '@modules/mfa/interfaces/mfa.interface';
import type {
    Country,
    EnumQueueName,
    EnumStorageDisk,
    EnumUserReauthenticationAction,
    Prisma,
    User,
    UserMobileNumber,
    UserPhoto,
    Verification,
} from '@generated/prisma-client/client';
import type { EnumUserProcess } from '@modules/user/enums/user.enum';
import type {
    UserAdminListSelect,
    UserForgotPasswordWithUserRecipientInclude,
    UserMobileNumberSummarySelect,
    UserRecipientSelect,
    UserSocialListSelect,
    UserVerificationWithUserStateInclude,
} from '@modules/user/constants/user.constant';
import type {
    IAuthPassword,
    IAuthPasswordTemporary,
    IAuthToken,
} from '@modules/auth/interfaces/auth.interface';
import type { IDeviceIdentity } from '@modules/device/interfaces/device.interface';
import type {
    IRole,
    IRoleWithPolicies,
} from '@modules/role/interfaces/role.interface';
import { EnumUserCreateWorkspaceContextType } from '@modules/user/enums/user.enum';
import type { IActivityLogActorPayload } from '@modules/activity-log/interfaces/activity-log.interface';
import type { IUserCreateVerification } from '@modules/user/interfaces/user.create.interface';

export interface IUserDeletedIdentity {
    email: string;
    username: string;
}

export interface IUser extends User {
    role: IRoleWithPolicies;
}

export interface IUserContext {
    user: IUser;
}

export interface IUserPasswordSet extends IUser {
    password: string;
}

export type IUserList = Prisma.UserGetPayload<{
    select: typeof UserAdminListSelect;
}>;

export type IUserName = Pick<User, 'name' | 'username'>;

export type IUserRecipient = Prisma.UserGetPayload<{
    select: typeof UserRecipientSelect;
}>;

export interface IUserRef {
    id: string;
    name: string | null;
    username: string;
    photo: UserPhoto | null;
    createdAt: Date;
    createdBy: string | null;
    updatedAt: Date;
    updatedBy: string | null;
    deletedAt: Date | null;
    deletedBy: string | null;
}

export interface IUserMember extends IUserRef {
    email: string;
}

export interface IUserRefView extends Omit<IUserRef, 'photo'> {
    photo: IStorageAssetView | null;
}

export interface IUserMemberView extends IUserRefView {
    email: string;
}

export interface IUserMobileNumber extends UserMobileNumber {
    country: Country;
}

export interface IUserProfile extends IUser {
    mobileNumbers: IUserMobileNumber[];
    country: Country;
}

export interface IUserProfileView extends Omit<IUserProfile, 'photo'> {
    photo: IStorageAssetView | null;
}

export interface IUserListView extends Omit<IUserList, 'photo'> {
    photo: IStorageAssetView | null;
}

export interface IUserForgotPasswordCreate {
    expiredAt: Date;
    expiresInMinutes: number;
    resendInMinutes: number;
    reference: string;
    token: string;
    hashedToken: string;
    link: string;
}

export interface IUserRegistrationPrepared {
    input: IUserCreateWithWorkspaceInput;
    emailVerification: IUserVerificationEmailCreate;
}

export interface IUserVerificationEmailCreate {
    type: typeof EnumVerificationType.email;
    expiredAt: Date;
    expiresInMinutes: number;
    resendInMinutes: number;
    reference: string;
    token: string;
    hashedToken: string;
    link: string;
}

export interface IUserVerificationReauthenticationCreate {
    verification: IUserCreateVerification;
    otp: string;
    action: EnumUserReauthenticationAction;
    expiresInMinutes: number;
}

export interface IUserVerificationMobileCreate {
    verification: IUserCreateVerification;
    otp: string;
    expiresInMinutes: number;
}

export type IUserVerificationWithUser = Prisma.VerificationGetPayload<{
    include: typeof UserVerificationWithUserStateInclude;
}>;

export interface IUserVerificationEmailTarget {
    verification: Verification;
    user: IUserVerificationWithUser['user'];
}

export interface IUserCreateWorkspacePersonal {
    type: EnumUserCreateWorkspaceContextType.personal;
    workspaceId: string;
    slugCandidates: string[];
    name: string;
}

export interface IUserCreateWorkspaceInvite {
    type: EnumUserCreateWorkspaceContextType.invite;
    workspaceId: string;
    workspaceInviteId: string;
    invitedByUserId: string;
    workspaceMemberRole: EnumWorkspaceMemberRole;
    projectId: string | null;
    projectMemberRole: EnumProjectMemberRole | null;
}

export type IUserCreateWorkspaceContext =
    IUserCreateWorkspacePersonal | IUserCreateWorkspaceInvite;

export type IUserCreateRole = Pick<IRole, 'id'>;

export interface IUserRegistrationResolved {
    roleId: string;
    workspaceContext: IUserCreateWorkspaceContext;
}

export interface IUserCreateContract {
    createdAction: EnumActivityLogAction;
    logsVerificationEmailRequest: boolean;
    passwordHistoryType: EnumPasswordHistoryType | null;
    personalWorkspaceAction: EnumActivityLogAction;
    logsActingAdmin: boolean;
}

export interface IUserTermPolicyContract {
    requiredTypes: EnumTermPolicyType[];
}

export interface IUserCreateLogin {
    loginAt: Date;
    ipAddress: string | null;
    loginFrom: EnumUserLoginFrom;
    loginWith: EnumUserLoginWith;
}

export interface IUserCreateWithWorkspaceInput {
    userId: string;
    email: string;
    name: string | null;
    username: string;
    countryId: string;
    roleId: string;
    signUpFrom: EnumUserSignUpFrom;
    signUpWith: EnumUserSignUpWith;
    isVerified: boolean;
    verifiedAt: Date | null;
    acceptedTermPolicyTypes: EnumTermPolicyType[];
    password: IAuthPassword | null;
    passwordHistoryType: EnumPasswordHistoryType | null;
    verification: IUserCreateVerification | null;
    login: IUserCreateLogin | null;
    workspaceContext: IUserCreateWorkspaceContext;
    createdAt: Date;
    createdBy: string;
}

export interface IUserCheckEmail {
    badWord: boolean;
    exist: boolean;
}

export interface IUserCheckUsername extends IUserCheckEmail {
    pattern: boolean;
}

export interface IUserImportUsernameChecks {
    existing: string[];
    badWords: boolean[];
}

export interface IUserImportChecks {
    existingEmails: string[];
    usernameChecks: IUserImportUsernameChecks;
}

export interface IUserCreateByAdmin {
    username: string;
    email: string;
    name: string | null;
    roleId: string;
    countryId: string;
}

export interface IUserCreateByAdminPrepared {
    input: IUserCreateWithWorkspaceInput;
    password: IAuthPasswordTemporary;
    passwordString: string;
}

export interface IUserImport {
    username: string;
    email: string;
    name: string | null;
}

export interface IUserImportEncrypted extends Omit<IUserImport, 'email'> {
    encryptedEmail: string;
}

export interface IUserImportPrepared {
    inputs: IUserCreateWithWorkspaceInput[];
    passwordHasheds: IAuthPasswordTemporary[];
    passwordStrings: string[];
}

export interface IUserUpdateProfile {
    name: string | null;
    countryId: string;
    gender: EnumUserGender;
}

export interface IUserUpdateStatus {
    status: EnumUserStatus;
    passwordAttempt: number;
    passwordLockedUntil: Date | null;
}

export interface IUserGeneratePhotoProfile {
    extension: EnumFileExtensionImage;
    size: number;
}

export interface IUserUpdatePhotoProfile {
    key: string;
}

export interface IUserGenerateImport {
    size: number;
}

export interface IUserImportByAdminKey {
    key: string;
}

export type IUserMobileNumberSummary = Prisma.UserMobileNumberGetPayload<{
    select: typeof UserMobileNumberSummarySelect;
}>;

export interface IUserMobileNumberInput {
    number: string;
    phoneCode: string;
    countryId: string;
}

export interface IUserCredential {
    user: IUser;
    hashedPassword: string;
}

export interface IUserLoginSocial {
    username: string;
    name: string | null;
    countryId: string;
    from: EnumUserLoginFrom;
    device: IDeviceIdentity;
    cookies: boolean;
    marketing: boolean;
    inviteToken: string | null;
}

export interface IUserRegistration {
    username: string;
    email: string;
    name: string | null;
    countryId: string;
    password: string;
    from: EnumUserSignUpFrom;
    cookies: boolean;
    marketing: boolean;
    inviteToken: string | null;
}

export interface IUserPasswordTemporary {
    password: IAuthPasswordTemporary;
    passwordString: string;
}

export type IUserForgotPassword = Prisma.ForgotPasswordGetPayload<{
    include: typeof UserForgotPasswordWithUserRecipientInclude;
}>;

export interface IUserForgotPasswordPrepared {
    user: User;
    forgot: IUserForgotPasswordCreate;
}

export interface IUserReauthenticationInput extends IMfaReauthenticationInput {
    action: EnumUserReauthenticationAction;
    password: string | null;
    otp: string | null;
}

export interface IUserPasswordAttemptLimit {
    maxAttempts: number;
    lockedUntil: Date;
}

export interface IUserReauthenticationPasswordResult {
    isPasswordChecked: boolean;
    limit: IUserPasswordAttemptLimit | null;
}

export interface IUserAuthMfaChallenge {
    challengeToken: string;
    expiresInMs: number;
    methods: EnumMfaMethod[];
    passkeyOptions: PublicKeyCredentialRequestOptionsJSON | null;
}

interface IUserAuthOutcomeBase {
    lastWorkspaceId: string | null;
    lastWorkspaceChangedAt: Date | null;
}

export interface IUserAuthTokenOutcome extends IUserAuthOutcomeBase {
    isMfaRequired: false;
    tokens: IAuthToken;
    mfa?: never;
}

export interface IUserAuthMfaOutcome extends IUserAuthOutcomeBase {
    isMfaRequired: true;
    mfa: IUserAuthMfaChallenge;
    tokens?: never;
}

export type IUserAuthOutcome = IUserAuthTokenOutcome | IUserAuthMfaOutcome;

export interface IUserDeletePhotoPayload {
    userId: string;
    disk: EnumStorageDisk;
    key: string;
}

export interface IUserDeleteImportPayload {
    userId: string;
    disk: EnumStorageDisk;
    key: string;
}

export interface IUserImportByAdminEncryptedPayload {
    rows: IUserImportEncrypted[];
    activityLog: IActivityLogActorPayload;
    created: number | null;
}

export interface IUserExportByAdminPayload {
    status: EnumUserStatus[];
    roleId: string | null;
    countryId: string | null;
    activityLog: IActivityLogActorPayload;
    exported: number | null;
}

export interface IUserDeleteSelfPayload {
    userId: string;
    ownedWorkspaceIds: string[];
    activityLog: IActivityLogActorPayload;
}

export interface IUserRevokeSocialTokenEncryptedPayload {
    userId: string;
    provider: EnumUserSocialProvider;
    tokenClientId: string;
    encryptedToken: string;
}

export interface IUserExport {
    id: string;
    createdAt: Date;
    createdBy: string | null;
    updatedAt: Date;
    updatedBy: string | null;
    deletedAt: Date | null;
    deletedBy: string | null;
    name: string | null;
    username: string;
    isVerified: boolean;
    verifiedAt: Date | null;
    email: string;
    roleId: string;
    status: EnumUserStatus;
    countryId: string;
    photo: string | null;
    role: string;
}

export interface IUserExportUploaded {
    count: number;
    link: string;
    expiredAt: string;
}

export interface IUserSocialLoginContract {
    signUpWith: EnumUserSignUpWith;
    featureFlagKey: EnumFeatureFlagKey;
    loginAction: EnumActivityLogAction;
    invalidException: new (rawError: unknown) => AppBaseException;
}

export type IUserSocialLoginContracts = Record<
    EnumUserSocialProvider,
    IUserSocialLoginContract
>;

export interface IUserSocialCreate {
    userId: string;
    provider: EnumUserSocialProvider;
    subject: string;
    encryptedToken: string | null;
    tokenClientId: string | null;
    createdBy: string;
}

export type IUserSocialList = Prisma.UserSocialGetPayload<{
    select: typeof UserSocialListSelect;
}>;

export interface IUserSocialToken {
    provider: EnumUserSocialProvider;
    encryptedToken: string;
    tokenClientId: string;
}

export interface IUserCreateContracts {
    signUp: IUserCreateContract;
    social: IUserCreateContract;
    admin: IUserCreateContract;
}

export interface IUserDeletePhotoEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.user;
    name: EnumUserProcess.deletePhoto;
    data: IUserDeletePhotoPayload;
}

export interface IUserDeleteImportEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.user;
    name: EnumUserProcess.deleteImport;
    data: IUserDeleteImportPayload;
}

export interface IUserImportByAdminEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.user;
    name: EnumUserProcess.importByAdmin;
    data: IUserImportByAdminEncryptedPayload;
}

export interface IUserExportByAdminEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.user;
    name: EnumUserProcess.exportByAdmin;
    data: IUserExportByAdminPayload;
}

export interface IUserDeleteSelfEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.user;
    name: EnumUserProcess.deleteSelf;
    data: IUserDeleteSelfPayload;
}

export interface IUserRevokeSocialTokenEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.user;
    name: EnumUserProcess.revokeSocialToken;
    data: IUserRevokeSocialTokenEncryptedPayload;
}

export interface IUserDeletePhotoQueueResponse extends IQueueResponse {
    key: string;
}

export interface IUserDeleteImportQueueResponse extends IQueueResponse {
    key: string;
}

export interface IUserImportByAdminQueueResponse extends IQueueResponse {
    created: number;
}

export interface IUserExportByAdminQueueResponse extends IQueueResponse {
    exported: number;
}

export interface IUserPurgeExpiredQueueResponse extends IQueueResponse {
    verifications: number;
    forgotPasswords: number;
}
