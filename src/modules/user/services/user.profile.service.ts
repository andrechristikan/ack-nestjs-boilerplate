import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { FileSniffSizeInBytes } from '@common/file/constants/file.constant';
import { FileExtensionInvalidException } from '@common/file/exceptions/file.extension-invalid.exception';
import { FileService } from '@common/file/services/file.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { StorageObjectNotFoundException } from '@common/storage/exceptions/storage.object-not-found.exception';
import type {
    IStorageSignedUpload,
    IStoredAsset,
    IStoredAssetReference,
} from '@common/storage/interfaces/storage.interface';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import type { UserPhoto } from '@generated/prisma-client/client';
import {
    EnumActivityLogAction,
    EnumStorageDisk,
} from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { UserPhotoContentInvalidException } from '@modules/user/exceptions/user.photo-content-invalid.exception';
import { UserPhotoKeyInvalidException } from '@modules/user/exceptions/user.photo-key-invalid.exception';
import { UserPhotoSizeExceededException } from '@modules/user/exceptions/user.photo-size-exceeded.exception';
import type {
    IUserGeneratePhotoProfile,
    IUserPhotoProfileCheck,
    IUserUpdatePhotoProfile,
    IUserUpdateProfile,
} from '@modules/user/interfaces/user.interface';
import { UserQueue } from '@modules/user/queues/user.queue';
import { UserRepository } from '@modules/user/repositories/user.repository';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UserProfileService {
    private readonly scopePrefixPattern: string;
    private readonly maxSizeInBytes: number;

    constructor(
        private readonly userRepository: UserRepository,
        private readonly objectStorageService: ObjectStorageService,
        private readonly fileService: FileService,
        private readonly outboxService: OutboxService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly userQueue: UserQueue,
        private readonly configService: ConfigService
    ) {
        this.scopePrefixPattern = this.configService.get<string>(
            'user.photo.scopePrefixPattern'
        )!;
        this.maxSizeInBytes = this.configService.get<number>(
            'user.photo.maxSizeInBytes'
        )!;
    }

    private createPhotoScopePrefix(userId: string): string {
        return this.scopePrefixPattern.replace('{userId}', () => userId);
    }

    private isPhotoProfileKeyOwned(userId: string, key: string): boolean {
        const photoPath = this.createPhotoScopePrefix(userId);

        return key.startsWith(photoPath) && key.length > photoPath.length;
    }

    private isPhotoSizeAllowed(size: number): boolean {
        return size <= this.maxSizeInBytes;
    }

    private async deletePreviousPhotoInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        previousPhoto: UserPhoto | null,
        current: IStoredAssetReference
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

    async deletePhotoObject(asset: IStoredAssetReference): Promise<void> {
        await this.objectStorageService.delete(asset);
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
        const contentType = this.fileService.extractMimeFromFilename(
            `photo.${extension}`
        );
        if (contentType === null) {
            throw new FileExtensionInvalidException();
        }
        return this.objectStorageService.createSignedUpload(
            { disk: EnumStorageDisk.public, scopePrefix },
            { contentType, size }
        );
    }

    /** Reads the uploaded object and returns the size and content verdicts; throws `UserPhotoKeyInvalidException` for a key outside the user's photo path or a missing object; writes nothing. */
    async checkPhotoProfile(
        authContext: IAuthJwtAccessContext,
        { key }: IUserUpdatePhotoProfile
    ): Promise<IUserPhotoProfileCheck> {
        const userId = authContext.userId;
        const isOwned = this.isPhotoProfileKeyOwned(userId, key);
        if (!isOwned) {
            throw new UserPhotoKeyInvalidException();
        }

        try {
            const [aws, head] = await Promise.all([
                this.objectStorageService.stat({
                    key,
                    disk: EnumStorageDisk.public,
                }),
                this.objectStorageService.readBytes(
                    { key, disk: EnumStorageDisk.public },
                    FileSniffSizeInBytes
                ),
            ]);
            const isSizeAllowed = this.isPhotoSizeAllowed(aws.size);
            const extension =
                this.fileService.extractExtensionFromFilename(key);
            const isContentValid = await this.fileService.isContentOfExtension(
                head,
                extension
            );

            return { isSizeAllowed, isContentValid, photo: aws };
        } catch (err: unknown) {
            if (err instanceof StorageObjectNotFoundException) {
                throw new UserPhotoKeyInvalidException();
            }
            if (err instanceof AppBaseException) {
                throw err;
            }

            throw new AppUnknownException(err);
        }
    }

    isPhotoProfileRejected({
        isSizeAllowed,
        isContentValid,
    }: IUserPhotoProfileCheck): boolean {
        return !isSizeAllowed || !isContentValid;
    }

    assertPhotoSizeAllowed({ isSizeAllowed }: IUserPhotoProfileCheck): void {
        if (!isSizeAllowed) {
            throw new UserPhotoSizeExceededException();
        }
    }

    assertPhotoContentValid({ isContentValid }: IUserPhotoProfileCheck): void {
        if (!isContentValid) {
            throw new UserPhotoContentInvalidException();
        }
    }

    /** Adds the delete row of an uploaded photo whose size or content was rejected on the caller's transaction. */
    async deleteRejectedPhotoInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        photo: IStoredAsset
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
        photo: IStoredAsset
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
            null,
            {
                action: EnumActivityLogAction.userPhotoProfileUpdated,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }

    async prepareUploadPhotoProfile(
        authContext: IAuthJwtAccessContext,
        photo: IStoredAsset
    ): Promise<IStoredAsset> {
        const isOwned = this.isPhotoProfileKeyOwned(
            authContext.userId,
            photo.key
        );
        if (!isOwned || photo.disk !== EnumStorageDisk.public) {
            throw new UserPhotoKeyInvalidException();
        }
        const isSizeAllowed = this.isPhotoSizeAllowed(photo.size);
        if (!isSizeAllowed) {
            throw new UserPhotoSizeExceededException();
        }
        return photo;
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
            null,
            {
                action: EnumActivityLogAction.userUsernameClaimed,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }
}
