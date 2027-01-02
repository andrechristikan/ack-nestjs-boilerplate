import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type {
    IPaginationCursorReturn,
    IPaginationEqual,
    IPaginationIn,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { IStorageAsset } from '@common/storage/interfaces/storage.interface';
import type { UserClaimUsernameRequestDto } from '@modules/user/dtos/request/user.claim-username.request.dto';
import type {
    IUser,
    IUserCreateWithWorkspaceInput,
    IUserDeletedIdentity,
    IUserList,
    IUserProfile,
    IUserRecipient,
    IUserUpdateProfile,
    IUserUpdateStatus,
} from '@modules/user/interfaces/user.interface';
import {
    EnumUserLoginFrom,
    EnumUserLoginWith,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import type { User } from '@generated/prisma-client/client';
import type { IAuthPassword } from '@modules/auth/interfaces/auth.interface';

export interface IUserRepository {
    findWithPaginationOffset(
        { where, ...params }: IPaginationQueryOffsetParams,
        status: Record<string, IPaginationIn> | null,
        roleId: Record<string, IPaginationEqual> | null,
        countryId: Record<string, IPaginationEqual> | null
    ): Promise<IResponsePaginationReturn<IUserList>>;
    findActiveRecipientsCursor(
        cursor: string | null,
        limit: number,
        createdBefore: Date
    ): Promise<IPaginationCursorReturn<IUserRecipient>>;
    findActiveRecipientsByIds(
        ids: string[],
        createdBefore: Date
    ): Promise<IUserRecipient[]>;
    findOneById(id: string): Promise<User | null>;
    findOneActiveById(id: string): Promise<User | null>;
    findOneActiveByEmail(email: string): Promise<User | null>;
    findOneWithRoleByEmail(email: string): Promise<IUser | null>;
    findOneProfileById(id: string): Promise<IUserProfile | null>;
    findOneWithRoleById(id: string): Promise<IUser | null>;
    findByEmailsOrUsernames(
        emails: string[],
        usernames: string[]
    ): Promise<IUserRecipient[]>;
    findExport(
        status: EnumUserStatus[],
        roleId: string | null,
        countryId: string | null,
        take: number
    ): Promise<IUserList[]>;
    countExport(
        status: EnumUserStatus[],
        roleId: string | null,
        countryId: string | null
    ): Promise<number>;
    countByIds(userIds: string[]): Promise<number>;
    existsByEmail(email: string): Promise<boolean>;
    existsByUsername(username: string): Promise<boolean>;
    createInTx(
        tx: IDatabaseTransactionClient,
        input: IUserCreateWithWorkspaceInput
    ): Promise<IUser>;
    createManyInTx(
        tx: IDatabaseTransactionClient,
        inputs: IUserCreateWithWorkspaceInput[]
    ): Promise<void>;
    updateStatusByAdminInTx(
        tx: IDatabaseTransactionClient,
        id: string,
        currentStatus: EnumUserStatus,
        { status, passwordAttempt, passwordLockedUntil }: IUserUpdateStatus
    ): Promise<User>;
    updateProfileInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { countryId, ...data }: IUserUpdateProfile
    ): Promise<User>;
    updatePhotoProfileInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        photo: IStorageAsset
    ): Promise<void>;
    clearPhotoProfileInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<void>;
    deleteSelfInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { email, username }: IUserDeletedIdentity,
        deletedAt: Date
    ): Promise<void>;
    claimUsernameInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { username }: UserClaimUsernameRequestDto
    ): Promise<User>;
    setLastWorkspaceInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        workspaceId: string
    ): Promise<void>;
    clearLastWorkspaceInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        workspaceId: string
    ): Promise<void>;
    updatePasswordInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { passwordCreated, passwordExpired, passwordHash }: IAuthPassword,
        updatedBy: string
    ): Promise<User>;
    incrementPasswordAttemptInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        maxAttempt: number,
        lockedUntil: Date
    ): Promise<boolean>;
    resetPasswordAttemptInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<User>;
    markVerifiedBySocialInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        verifiedAt: Date
    ): Promise<User>;
    markVerifiedInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        verifiedAt: Date
    ): Promise<User>;
    updateLoginInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        loginFrom: EnumUserLoginFrom,
        loginWith: EnumUserLoginWith,
        ipAddress: string | null,
        loginAt: Date,
        isPasswordAttemptReset: boolean
    ): Promise<User>;
    touchUpdatedByInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        isPasswordChecked: boolean
    ): Promise<void>;
}
