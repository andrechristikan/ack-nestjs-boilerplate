import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumFileExtension } from '@common/file/enums/file.enum';
import { FileExceedMaxDataExportException } from '@common/file/exceptions/file.exceed-max-data-export.exception';
import { FileService } from '@common/file/services/file.service';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { IPaginationIn } from '@common/pagination/interfaces/pagination.interface';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import type {
    IStorageAssetReference,
    IStorageConfirm,
    IStorageConfirmed,
    IStorageSignedUpload,
} from '@common/storage/interfaces/storage.interface';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import {
    EnumActivityLogAction,
    EnumStorageDisk,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
} from '@generated/prisma-client/client';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { UserImportRequestSchema } from '@modules/user/dtos/request/user.import.request.dto';
import type { UserImportRequestDto } from '@modules/user/dtos/request/user.import.request.dto';
import { UserImportContentInvalidException } from '@modules/user/exceptions/user.import-content-invalid.exception';
import { UserImportKeyInvalidException } from '@modules/user/exceptions/user.import-key-invalid.exception';
import { UserImportSizeExceededException } from '@modules/user/exceptions/user.import-size-exceeded.exception';
import { UserQueue } from '@modules/user/queues/user.queue';
import type { EnumUserStatus } from '@generated/prisma-client/client';
import { UserDefaultStatus } from '@modules/user/constants/user.list.constant';
import type { IActivityLogInput } from '@modules/activity-log/interfaces/activity-log.interface';
import { AuthPasswordService } from '@modules/auth/services/auth.password.service';
import { UserCreateContract } from '@modules/user/contracts/user.create.contract';
import { UserImportEmailExistException } from '@modules/user/exceptions/user.import-email-exist.exception';
import { UserImportUsernameExistException } from '@modules/user/exceptions/user.import-username-exist.exception';
import { UserUsernameContainBadWordException } from '@modules/user/exceptions/user.username-contain-bad-word.exception';
import type {
    IUserCreateRole,
    IUserCreateWithWorkspaceInput,
    IUserGenerateImport,
    IUserImport,
    IUserImportByAdminKey,
    IUserImportChecks,
    IUserImportPrepared,
    IUserImportUsernameChecks,
    IUserList,
} from '@modules/user/interfaces/user.interface';
import { UserRepository } from '@modules/user/repositories/user.repository';
import { UserCreateUtil } from '@modules/user/utils/user.create.util';
import { UserUtil } from '@modules/user/utils/user.util';
import { UserVerificationUtil } from '@modules/user/utils/user.verification.util';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UserImportService {
    private readonly temporaryPath: string;
    private readonly scopePrefixPattern: string;
    private readonly maxSizeInBytes: number;
    private readonly signedUploadExpiresInMs: number;
    private readonly maxDataImport: number;
    private readonly maxDataExport: number;

    constructor(
        private readonly userRepository: UserRepository,
        private readonly userUtil: UserUtil,
        private readonly userCreateUtil: UserCreateUtil,
        private readonly userVerificationUtil: UserVerificationUtil,
        private readonly authPasswordService: AuthPasswordService,
        private readonly storageObjectService: StorageObjectService,
        private readonly fileService: FileService,
        private readonly outboxService: OutboxService,
        private readonly userQueue: UserQueue,
        private readonly databaseUtil: DatabaseUtil,
        private readonly helperDateService: HelperDateService,
        private readonly helperStringService: HelperStringService,
        private readonly configService: ConfigService
    ) {
        this.temporaryPath = this.configService.get<string>(
            'storage.temporaryPath'
        )!;
        this.scopePrefixPattern = this.configService.get<string>(
            'user.importScopePrefixPattern'
        )!;
        this.maxSizeInBytes = this.configService.get<number>(
            'user.importMaxSizeInBytes'
        )!;
        this.signedUploadExpiresInMs = this.configService.get<number>(
            'user.importSignedUploadExpiresInMs'
        )!;
        this.maxDataImport =
            this.configService.get<number>('user.maxDataImport')!;
        this.maxDataExport =
            this.configService.get<number>('user.maxDataExport')!;
    }

    private createImportScopePrefix(userId: string): string {
        return this.helperStringService.fillPattern(this.scopePrefixPattern, {
            temporaryPath: this.temporaryPath,
            userId,
        });
    }

    private isImportKeyOwned(userId: string, key: string): boolean {
        const scopePrefix = this.createImportScopePrefix(userId);

        return key.startsWith(scopePrefix) && key.length > scopePrefix.length;
    }

    async generateImportPresignByAdmin(
        authContext: IAuthJwtAccessContext,
        { size }: IUserGenerateImport
    ): Promise<IStorageSignedUpload> {
        if (size > this.maxSizeInBytes) {
            throw new UserImportSizeExceededException();
        }

        const scopePrefix = this.createImportScopePrefix(authContext.userId);

        return this.storageObjectService.createSignedUpload(
            { disk: EnumStorageDisk.private, scopePrefix },
            {
                extension: EnumFileExtension.csv,
                size,
                expiresInMs: this.signedUploadExpiresInMs,
            }
        );
    }

    /** Confirms the uploaded csv against the import cap and returns the verdict; throws `UserImportKeyInvalidException` for a key outside the admin's import scope or a file that does not exist; writes nothing. */
    async checkImportByAdmin(
        authContext: IAuthJwtAccessContext,
        { key }: IUserImportByAdminKey
    ): Promise<IStorageConfirm> {
        const isOwned = this.isImportKeyOwned(authContext.userId, key);
        if (!isOwned) {
            throw new UserImportKeyInvalidException();
        }

        const confirm = await this.storageObjectService.confirm(
            { key, disk: EnumStorageDisk.private },
            EnumFileExtension.csv,
            this.maxSizeInBytes
        );
        if (confirm.status === EnumStorageConfirmStatus.missing) {
            throw new UserImportKeyInvalidException();
        }

        return confirm;
    }

    /** Returns the confirmed verdict and throws the import exception of a refusal. */
    assertImportConfirmedByAdmin(confirm: IStorageConfirm): IStorageConfirmed {
        if (confirm.status === EnumStorageConfirmStatus.confirmed) {
            return confirm;
        }

        switch (confirm.status) {
            case EnumStorageConfirmStatus.tooLarge:
                throw new UserImportSizeExceededException();
            case EnumStorageConfirmStatus.missing:
                throw new UserImportKeyInvalidException();
            case EnumStorageConfirmStatus.empty:
            case EnumStorageConfirmStatus.invalidContent:
                throw new UserImportContentInvalidException();
        }
    }

    /** Answers true for a refusal of the import (an exception below 500); an outage or a foreign error answers false. */
    isImportRefusal(err: unknown): err is AppBaseException {
        return (
            err instanceof AppBaseException &&
            err.httpStatus < HttpStatus.INTERNAL_SERVER_ERROR
        );
    }

    async readImportRowsByAdmin(
        body: Buffer | null
    ): Promise<UserImportRequestDto[]> {
        const rows = this.fileService.readCsv(
            body === null ? '' : body.toString('utf-8')
        );

        return this.fileService.validateCsvRows(
            rows,
            UserImportRequestSchema,
            this.maxDataImport
        );
    }

    /** Adds the delete row of a csv whose import was refused on the caller's transaction. */
    async deleteRejectedImportInTx(
        tx: IDatabaseTransactionClient,
        authContext: IAuthJwtAccessContext,
        asset: IStorageAssetReference
    ): Promise<void> {
        const effect = this.userQueue.deleteImportEffect(
            authContext.userId,
            asset
        );
        await this.outboxService.addInTx(tx, effect);
    }

    async deleteImportObject(asset: IStorageAssetReference): Promise<void> {
        await this.storageObjectService.delete(asset);
    }

    assertEmailsAvailable(existingEmails: string[]): void {
        if (existingEmails.length > 0) {
            throw new UserImportEmailExistException(existingEmails.join(', '));
        }
    }

    async getImportByAdminChecks(
        emails: string[],
        usernames: string[]
    ): Promise<IUserImportChecks> {
        const emailSet = new Set(emails);
        const usernameSet = new Set(usernames);
        const badWords = usernames.map(username =>
            this.userUtil.hasBadWord(username)
        );
        const existingUsers = await this.userRepository.findByEmailsOrUsernames(
            emails,
            usernames
        );

        return {
            existingEmails: existingUsers
                .filter(user => emailSet.has(user.email))
                .map(user => user.email),
            usernameChecks: {
                existing: existingUsers
                    .filter(user => usernameSet.has(user.username))
                    .map(user => user.username),
                badWords,
            },
        };
    }

    assertImportByAdminRows(
        data: IUserImport[],
        { existing, badWords }: IUserImportUsernameChecks
    ): void {
        const emails = new Set<string>();
        const duplicateEmails = new Set<string>();
        const usernames = new Set<string>();
        const duplicateUsernames = new Set<string>();
        for (const { email, username } of data) {
            if (emails.has(email)) {
                duplicateEmails.add(email);
            }

            if (usernames.has(username)) {
                duplicateUsernames.add(username);
            }

            emails.add(email);
            usernames.add(username);
        }

        if (duplicateEmails.size > 0) {
            throw new UserImportEmailExistException(
                [...duplicateEmails].join(', ')
            );
        } else if (existing.length > 0) {
            throw new UserImportUsernameExistException(existing.join(', '));
        } else if (duplicateUsernames.size > 0) {
            throw new UserImportUsernameExistException(
                [...duplicateUsernames].join(', ')
            );
        } else if (badWords.some(containsBadWord => containsBadWord)) {
            throw new UserUsernameContainBadWordException();
        }
    }

    async prepareImportByAdmin(
        data: IUserImport[],
        createdBy: string,
        role: IUserCreateRole,
        countryId: string
    ): Promise<IUserImportPrepared> {
        const emails = data.map(item => item.email);
        const usernames = data.map(item => item.username);

        const totalData = data.length;
        const userIds = Array(totalData)
            .fill(0)
            .map(() => this.databaseUtil.createId());
        const passwords = Array(totalData)
            .fill(0)
            .map(() => this.authPasswordService.createRandom());
        const passwordHasheds = await Promise.all(
            passwords.map(password =>
                this.authPasswordService.create(password, {
                    temporary: true,
                })
            )
        );
        const workspaces =
            this.userCreateUtil.buildPersonalWorkspaces(usernames);
        const createdAt = this.helperDateService.now();
        const verifications = emails.map(email =>
            this.userVerificationUtil.createVerified(email)
        );
        const inputs: IUserCreateWithWorkspaceInput[] = data.map(
            ({ email, name }, index) => {
                const verification = verifications[index]!;

                return {
                    userId: userIds[index]!,
                    email,
                    name,
                    username: usernames[index]!,
                    countryId,
                    roleId: role.id,
                    signUpFrom: EnumUserSignUpFrom.admin,
                    signUpWith: EnumUserSignUpWith.credential,
                    isVerified: true,
                    verifiedAt: verification.verifiedAt,
                    acceptedTermPolicyTypes: [],
                    password: passwordHasheds[index]!,
                    passwordHistoryType:
                        UserCreateContract.admin.passwordHistoryType,
                    verification,
                    login: null,
                    workspace: workspaces[index]!,
                    invite: null,
                    createdAt,
                    createdBy,
                };
            }
        );

        return { inputs, passwordHasheds, passwordStrings: passwords };
    }

    async exportByAdmin(
        status: EnumUserStatus[],
        roleId: string | null,
        countryId: string | null
    ): Promise<IUserList[]> {
        return this.userRepository.findExport(
            status,
            roleId,
            countryId,
            this.maxDataExport
        );
    }

    async assertExportByAdminWithinCap(
        status: EnumUserStatus[],
        roleId: string | null,
        countryId: string | null
    ): Promise<void> {
        const count = await this.userRepository.countExport(
            status,
            roleId,
            countryId
        );

        if (count > this.maxDataExport) {
            throw new FileExceedMaxDataExportException();
        }
    }

    resolveExportByAdminStatus(
        status: Record<string, IPaginationIn> | null
    ): EnumUserStatus[] {
        if (status === null) {
            return UserDefaultStatus;
        }

        const selected = new Set<string>(
            Object.values(status).flatMap(filter => filter.in)
        );

        return UserDefaultStatus.filter(value => selected.has(value));
    }

    buildImportByAdminStages(
        inputs: IUserCreateWithWorkspaceInput[]
    ): IActivityLogInput<EnumActivityLogAction>[] {
        const stages = this.userCreateUtil.buildStages(
            UserCreateContract.admin,
            inputs
        );

        return [
            {
                action: EnumActivityLogAction.adminUserImported,
                metadata: { userCount: inputs.length },
            },
            ...stages,
        ];
    }
}
