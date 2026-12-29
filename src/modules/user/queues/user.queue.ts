import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { QueueBase } from '@common/queue/bases/queue.base';
import {
    EnumUserEncryptionPurpose,
    EnumUserProcess,
} from '@modules/user/enums/user.enum';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import type { IStorageAssetReference } from '@common/storage/interfaces/storage.interface';
import type {
    EnumUserSocialProvider,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import type { IActivityLogActorPayload } from '@modules/activity-log/interfaces/activity-log.interface';
import type {
    IUserDeleteImportEffect,
    IUserDeletePhotoEffect,
    IUserDeleteSelfEffect,
    IUserExportByAdminEffect,
    IUserImport,
    IUserImportByAdminEffect,
    IUserRevokeSocialTokenEffect,
} from '@modules/user/interfaces/user.interface';

@Injectable()
export class UserQueue extends QueueBase {
    private readonly encryptionSecret: string;

    constructor(
        @InjectQueue(EnumQueueName.user)
        protected override readonly queue: Queue,
        private readonly configService: ConfigService,
        private readonly helperEncryptionService: HelperEncryptionService
    ) {
        super(queue);

        this.encryptionSecret = this.configService.get<string>(
            'app.encryptionSecret'
        )!;
    }

    deletePhotoEffect(
        userId: string,
        photo: IStorageAssetReference
    ): IUserDeletePhotoEffect {
        return {
            queue: EnumQueueName.user,
            name: EnumUserProcess.deletePhoto,
            data: { userId, disk: photo.disk, key: photo.key },
            priority: EnumQueuePriority.low,
            idempotencyKey: null,
        };
    }

    deleteImportEffect(
        userId: string,
        asset: IStorageAssetReference
    ): IUserDeleteImportEffect {
        return {
            queue: EnumQueueName.user,
            name: EnumUserProcess.deleteImport,
            data: { userId, disk: asset.disk, key: asset.key },
            priority: EnumQueuePriority.low,
            idempotencyKey: null,
        };
    }

    importByAdminEffect(
        rows: IUserImport[],
        activityLog: IActivityLogActorPayload
    ): IUserImportByAdminEffect {
        return {
            queue: EnumQueueName.user,
            name: EnumUserProcess.importByAdmin,
            data: {
                rows: rows.map(({ email, ...row }) => {
                    const encryptedEmail =
                        this.helperEncryptionService.aes256Encrypt(
                            email,
                            this.encryptionSecret,
                            EnumUserEncryptionPurpose.import,
                            activityLog.actorUserId
                        );

                    return { ...row, encryptedEmail };
                }),
                activityLog,
                created: null,
            },
            priority: EnumQueuePriority.medium,
            idempotencyKey: null,
        };
    }

    exportByAdminEffect(
        status: EnumUserStatus[],
        roleId: string | null,
        countryId: string | null,
        activityLog: IActivityLogActorPayload
    ): IUserExportByAdminEffect {
        return {
            queue: EnumQueueName.user,
            name: EnumUserProcess.exportByAdmin,
            data: { status, roleId, countryId, activityLog, exported: null },
            priority: EnumQueuePriority.medium,
            idempotencyKey: null,
        };
    }

    revokeSocialTokenEffect(
        userId: string,
        provider: EnumUserSocialProvider,
        tokenClientId: string,
        encryptedToken: string
    ): IUserRevokeSocialTokenEffect {
        return {
            queue: EnumQueueName.user,
            name: EnumUserProcess.revokeSocialToken,
            data: { userId, provider, tokenClientId, encryptedToken },
            priority: EnumQueuePriority.low,
            idempotencyKey: null,
        };
    }

    deleteSelfEffect(
        userId: string,
        ownedWorkspaceIds: string[],
        activityLog: IActivityLogActorPayload
    ): IUserDeleteSelfEffect {
        return {
            queue: EnumQueueName.user,
            name: EnumUserProcess.deleteSelf,
            data: { userId, ownedWorkspaceIds, activityLog },
            priority: EnumQueuePriority.high,
            idempotencyKey: null,
        };
    }
}
