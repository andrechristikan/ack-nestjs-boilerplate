import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import type { UserPhoto } from '@generated/prisma-client/client';
import { UserPhotoContentInvalidException } from '@modules/user/exceptions/user.photo-content-invalid.exception';
import { UserPhotoKeyInvalidException } from '@modules/user/exceptions/user.photo-key-invalid.exception';
import { UserPhotoSizeExceededException } from '@modules/user/exceptions/user.photo-size-exceeded.exception';
import type {
    IUserGeneratePhotoProfile,
    IUserProfile,
    IUserProfileView,
    IUserUpdatePhotoProfile,
    IUserUpdateProfile,
} from '@modules/user/interfaces/user.interface';
import { UserRepository } from '@modules/user/repositories/user.repository';
import { UserUtil } from '@modules/user/utils/user.util';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserQueue } from '@modules/user/queues/user.queue';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import type {
    IStorageAsset,
    IStorageAssetReference,
    IStorageConfirm,
    IStorageConfirmed,
    IStorageSignedUpload,
} from '@common/storage/interfaces/storage.interface';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class UserProfileService {
    private readonly photoScopePrefixPattern: string;
    private readonly photoMaxSizeInBytes: number;
    private readonly photoSignedUploadExpiresInMs: number;

    constructor(
        private readonly userRepository: UserRepository,
        private readonly storageObjectService: StorageObjectService,
        private readonly fileService: FileService,
        private readonly outboxService: OutboxService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly userQueue: UserQueue,
        private readonly configService: ConfigService,
        private readonly helperStringService: HelperStringService,
        private readonly userUtil: UserUtil
    ) {
        this.photoScopePrefixPattern = this.configService.get<string>(
            'user.photoScopePrefixPattern'
        )!;
        this.photoMaxSizeInBytes = this.configService.get<number>(
            'user.photoMaxSizeInBytes'
        )!;
        this.photoSignedUploadExpiresInMs = this.configService.get<number>(
            'user.photoSignedUploadExpiresInMs'
        )!;
    }

    private createPhotoScopePrefix(userId: string): string {
        return this.helperStringService.fillPattern(
            this.photoScopePrefixPattern,
            { userId }
        );
    }

    private isPhotoProfileKeyOwned(userId: string, key: string): boolean {
        const photoPath = this.createPhotoScopePrefix(userId);

        return key.startsWith(photoPath) && key.length > photoPath.length;
    }

    private isPhotoSizeAllowed(size: number): boolean {
        return size <= this.photoMaxSizeInBytes;
    }

    private async deletePreviousPhotoInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        previousPhoto: UserPhoto | null,
        current: IStorageAssetReference
    ): Promise<void> {
        if (
            previousPhoto === null ||
            (previousPhoto.disk === current.disk &&
                previousPhoto.key === current.key)
        ) {
            return;
        }

        await this.deleteOwnedPhotoInTx(tx, userId, previousPhoto);
    }

    /** Adds the photo delete row on the caller's transaction; adds nothing when the photo is null or not under the profile path of the user. */
    async deleteOwnedPhotoInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        photo: UserPhoto | null
    ): Promise<void> {
        if (photo === null) {
            return;
        }

        const isOwned = this.isPhotoProfileKeyOwned(userId, photo.key);
        if (!isOwned) {
            return;
        }

        const effect = this.userQueue.deletePhotoEffect(userId, photo);
        await this.outboxService.addInTx(tx, effect);
    }

    async deletePhotoObject(asset: IStorageAssetReference): Promise<void> {
        await this.storageObjectService.delete(asset);
    }

    toCensoredProfile(profile: IUserProfile): IUserProfile {
        const email = this.helperStringService.censorEmail(profile.email);
        const mobileNumbers = profile.mobileNumbers.map(mobileNumber =>
            this.userUtil.toCensoredMobileNumber(mobileNumber)
        );

        return { ...profile, email, mobileNumbers };
    }

    toProfileView(profile: IUserProfile): IUserProfileView {
        const photo = this.storageObjectService.toAssetView(profile.photo);

        return { ...profile, photo };
    }

    async updateProfileInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        { countryId, ...data }: IUserUpdateProfile
    ): Promise<void> {
        await this.userRepository.updateProfileInTx(tx, userId, {
            countryId,
            ...data,
        });
    }

    async clearPhotoProfileInTx(
        tx: IDatabaseTransactionClient,
        userId: string
    ): Promise<void> {
        await this.userRepository.clearPhotoProfileInTx(tx, userId);
    }

    async generatePhotoProfilePresign(
        userId: string,
        { extension, size }: IUserGeneratePhotoProfile
    ): Promise<IStorageSignedUpload> {
        const isSizeAllowed = this.isPhotoSizeAllowed(size);
        if (!isSizeAllowed) {
            throw new UserPhotoSizeExceededException();
        }

        const scopePrefix = this.createPhotoScopePrefix(userId);

        return this.storageObjectService.createSignedUpload(
            { disk: EnumStorageDisk.public, scopePrefix },
            {
                extension,
                size,
                expiresInMs: this.photoSignedUploadExpiresInMs,
            }
        );
    }

    /** Confirms the uploaded object against the photo cap and returns the verdict; throws `UserPhotoKeyInvalidException` for a key outside the user's photo path or a missing object; writes nothing. */
    async checkPhotoProfile(
        authContext: IAuthJwtAccessContext,
        { key }: IUserUpdatePhotoProfile
    ): Promise<IStorageConfirm> {
        const isOwned = this.isPhotoProfileKeyOwned(authContext.userId, key);
        if (!isOwned) {
            throw new UserPhotoKeyInvalidException();
        }

        const declared = this.fileService.extractExtensionFromFilename(key);
        const extension =
            Object.values(EnumFileExtensionImage).find(
                image => image === declared
            ) ?? null;
        if (extension === null) {
            return { status: EnumStorageConfirmStatus.invalidContent };
        }

        const confirm = await this.storageObjectService.confirm(
            { key, disk: EnumStorageDisk.public },
            extension,
            this.photoMaxSizeInBytes
        );
        if (confirm.status === EnumStorageConfirmStatus.missing) {
            throw new UserPhotoKeyInvalidException();
        }

        return confirm;
    }

    /** Returns the confirmed verdict and throws the photo exception of a refusal. */
    assertPhotoProfileConfirmed(confirm: IStorageConfirm): IStorageConfirmed {
        if (confirm.status === EnumStorageConfirmStatus.confirmed) {
            return confirm;
        }

        switch (confirm.status) {
            case EnumStorageConfirmStatus.tooLarge:
                throw new UserPhotoSizeExceededException();
            case EnumStorageConfirmStatus.missing:
                throw new UserPhotoKeyInvalidException();
            case EnumStorageConfirmStatus.empty:
            case EnumStorageConfirmStatus.invalidContent:
                throw new UserPhotoContentInvalidException();
        }
    }

    /** Adds the delete row of an uploaded photo whose confirm was refused on the caller's transaction. */
    async deleteRejectedPhotoInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        photo: IStorageAssetReference
    ): Promise<void> {
        const effect = this.userQueue.deletePhotoEffect(userId, photo);
        await this.outboxService.addInTx(tx, effect);
    }

    /** Stores the photo, adds the delete row of a different previous photo under the profile path, and adds the entry on the caller's transaction. */
    async replacePhotoProfileInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        previousPhoto: UserPhoto | null,
        photo: IStorageAsset
    ): Promise<void> {
        const userId = authContext.userId;
        await Promise.all([
            this.userRepository.updatePhotoProfileInTx(tx, userId, photo),
            this.deletePreviousPhotoInTx(tx, userId, previousPhoto, photo),
        ]);
        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            {
                action: EnumActivityLogAction.userPhotoProfileUpdated,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }

    async claimUsernameInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        username: Lowercase<string>
    ): Promise<void> {
        await this.userRepository.claimUsernameInTx(tx, authContext.userId, {
            username,
        });
        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            {
                action: EnumActivityLogAction.userUsernameClaimed,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }
}
