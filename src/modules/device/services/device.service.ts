import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import type {
    IPaginationEqual,
    IPaginationQueryCursorParams,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    EnumActivityLogAction,
    EnumDeviceNotificationProvider,
    EnumDevicePlatform,
} from '@generated/prisma-client/client';
import type { IActivityLogMetadata } from '@modules/activity-log/interfaces/activity-log.interface';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { DeviceNotFoundException } from '@modules/device/exceptions/device.not-found.exception';
import type {
    IDeviceIdentity,
    IDeviceLoginUpsert,
    IDeviceOwnership,
    IDeviceOwnershipView,
    IDeviceOwnershipWithSession,
    IDeviceRefresh,
} from '@modules/device/interfaces/device.interface';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { DeviceOwnershipRepository } from '@modules/device/repositories/device.ownership.repository';
import { DeviceRepository } from '@modules/device/repositories/device.repository';
import { DeviceUtil } from '@modules/device/utils/device.util';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Duration } from 'luxon';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class DeviceService {
    private readonly logger = new Logger(DeviceService.name);
    private readonly idleTimeoutInMs: number;

    constructor(
        private readonly configService: ConfigService,
        private readonly deviceOwnershipRepository: DeviceOwnershipRepository,
        private readonly deviceRepository: DeviceRepository,
        private readonly helperDateService: HelperDateService,
        private readonly outboxService: OutboxService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly storageObjectService: StorageObjectService,
        private readonly deviceUtil: DeviceUtil
    ) {
        this.idleTimeoutInMs = this.configService.get<number>(
            'session.idleTimeoutInMs'
        )!;
    }

    private async clearTokenFromOtherUsersInTx(
        tx: IDatabaseTransactionClient,
        notificationToken: string | null,
        userId: string
    ): Promise<void> {
        if (notificationToken === null) {
            return;
        }

        await this.deviceOwnershipRepository.clearTokenFromOtherUsersInTx(
            tx,
            notificationToken,
            userId
        );
    }

    private resolveNotificationProvider(
        platform: EnumDevicePlatform,
        notificationToken: string | null
    ): EnumDeviceNotificationProvider | null {
        if (notificationToken === null) {
            return null;
        }

        switch (platform) {
            case EnumDevicePlatform.android:
                return EnumDeviceNotificationProvider.fcm;
            case EnumDevicePlatform.ios:
                return EnumDeviceNotificationProvider.apns;
            case EnumDevicePlatform.web:
            default:
                return null;
        }
    }

    toOwnershipView(
        row: IDeviceOwnership,
        isCurrentDevice: boolean
    ): IDeviceOwnershipView {
        const photo = this.storageObjectService.toAssetView(row.user.photo);
        const revokedByPhoto = this.storageObjectService.toAssetView(
            row.revokedBy?.photo ?? null
        );
        const revokedBy = row.revokedBy
            ? { ...row.revokedBy, photo: revokedByPhoto }
            : null;

        return {
            ...row,
            user: { ...row.user, photo },
            revokedBy,
            activeSessionCount: row._count.sessions,
            isCurrentDevice,
        };
    }

    isOwnedByOther(userId: string, actorUserId: string): boolean {
        return userId !== actorUserId;
    }

    mapActivityLogActorMetadata(
        deviceOwnership: IDeviceOwnership,
        sessionCount: number,
        timestamp: Date
    ): IActivityLogMetadata {
        const metadata = this.deviceUtil.mapActivityLogMetadata(
            deviceOwnership,
            sessionCount
        );

        return {
            ...metadata,
            targetUserId: deviceOwnership.userId,
            targetUsername: deviceOwnership.user.username,
            timestamp,
        };
    }

    mapActivityLogTargetMetadata(
        deviceOwnership: IDeviceOwnership,
        actorUserId: string,
        sessionCount: number,
        timestamp: Date
    ): IActivityLogMetadata {
        const metadata = this.deviceUtil.mapActivityLogMetadata(
            deviceOwnership,
            sessionCount
        );

        return {
            ...metadata,
            actorUserId,
            timestamp,
        };
    }

    async getListOffsetByAdmin(
        userId: string,
        pagination: IPaginationQueryOffsetParams,
        isRevoked?: Record<string, IPaginationEqual>
    ): Promise<IResponsePaginationReturn<IDeviceOwnership>> {
        const now = this.helperDateService.now();
        const idleSince = this.helperDateService.backward(
            now,
            Duration.fromObject({ milliseconds: this.idleTimeoutInMs })
        );

        return this.deviceOwnershipRepository.findWithPaginationOffsetByAdmin(
            userId,
            pagination,
            isRevoked ?? null,
            idleSince
        );
    }

    async getListCursor(
        userId: string,
        sessionId: string,
        pagination: IPaginationQueryCursorParams
    ): Promise<IResponsePaginationReturn<IDeviceOwnershipWithSession>> {
        const now = this.helperDateService.now();
        const idleSince = this.helperDateService.backward(
            now,
            Duration.fromObject({ milliseconds: this.idleTimeoutInMs })
        );

        return this.deviceOwnershipRepository.findActiveWithPaginationCursor(
            userId,
            sessionId,
            pagination,
            idleSince
        );
    }

    async getNotificationTokens(userId: string): Promise<string[]> {
        const now = this.helperDateService.now();
        const idleSince = this.helperDateService.backward(
            now,
            Duration.fromObject({ milliseconds: this.idleTimeoutInMs })
        );

        return this.deviceOwnershipRepository.findTokensByUserId(
            userId,
            now,
            idleSince
        );
    }

    async cleanupNotificationTokensInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        tokens: string[]
    ): Promise<void> {
        await this.deviceOwnershipRepository.clearTokensInTx(
            tx,
            userId,
            tokens
        );
    }

    async cleanupStaleNotificationTokens(
        thresholdInMs: number
    ): Promise<number> {
        return this.deviceOwnershipRepository.clearStaleTokens(thresholdInMs);
    }

    async upsertForLoginInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        device: IDeviceIdentity,
        now: Date
    ): Promise<IDeviceLoginUpsert> {
        const notificationProvider = this.resolveNotificationProvider(
            device.platform,
            device.notificationToken
        );
        const [upserted] = await Promise.all([
            this.deviceRepository.upsertByFingerprintInTx(
                tx,
                userId,
                device,
                now
            ),
            this.clearTokenFromOtherUsersInTx(
                tx,
                device.notificationToken,
                userId
            ),
        ]);
        const { deviceOwnership, isNewOwnership } =
            await this.deviceOwnershipRepository.upsertActiveInTx(
                tx,
                upserted.id,
                userId,
                device.notificationToken,
                notificationProvider,
                now
            );

        const otherOwnershipIds =
            await this.deviceOwnershipRepository.findOtherIdsByDeviceInTx(
                tx,
                upserted.id,
                userId
            );

        return {
            device: upserted,
            deviceOwnership,
            isNewDevice: isNewOwnership,
            otherOwnershipIds,
        };
    }

    async clearNotificationInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deviceOwnershipId: string,
        updatedBy: string,
        now: Date
    ): Promise<void> {
        const cleared =
            await this.deviceOwnershipRepository.clearNotificationInTx(
                tx,
                userId,
                deviceOwnershipId,
                updatedBy,
                now
            );
        if (!cleared) {
            this.logger.warn(
                { userId, deviceOwnershipId },
                'No live device to clear the notification token for'
            );
        }
    }

    async revokeAllByUserInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        revokedBy: string,
        now: Date
    ): Promise<void> {
        await this.deviceOwnershipRepository.revokeAllByUserInTx(
            tx,
            userId,
            revokedBy,
            now
        );
    }

    async touchOwnershipInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deviceOwnershipId: string,
        now: Date
    ): Promise<void> {
        const deviceId = await this.deviceOwnershipRepository.touchInTx(
            tx,
            userId,
            deviceOwnershipId,
            now
        );
        await this.deviceRepository.touchInTx(tx, deviceId, now);
    }

    /** Throws DeviceNotFoundException unless the user holds an unrevoked device ownership of that id. */
    async assertOwnershipUnrevoked(
        userId: string,
        deviceOwnershipId: string
    ): Promise<void> {
        const isUnrevoked =
            await this.deviceOwnershipRepository.existsUnrevokedById(
                userId,
                deviceOwnershipId
            );
        if (!isUnrevoked) {
            throw new DeviceNotFoundException();
        }
    }

    async removeOwnershipInTx(
        tx: IDatabaseTransactionClient,
        userId: string,
        deviceOwnershipId: string,
        removedBy: string,
        now: Date
    ): Promise<IDeviceOwnership> {
        const idleSince = this.helperDateService.backward(
            now,
            Duration.fromObject({ milliseconds: this.idleTimeoutInMs })
        );

        return this.deviceOwnershipRepository.removeOwnershipInTx(
            tx,
            userId,
            deviceOwnershipId,
            removedBy,
            now,
            idleSince
        );
    }

    /** Refreshes the ownership and its device on the caller's transaction, clears the token from other users, and adds the refresh entry; no live ownership throws DeviceNotFoundException. */
    async refreshInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        deviceOwnershipId: string,
        data: IDeviceRefresh
    ): Promise<void> {
        const userId = authContext.userId;
        const notificationProvider = this.resolveNotificationProvider(
            data.platform,
            data.notificationToken
        );
        const now = this.helperDateService.now();

        const deviceId = await this.deviceOwnershipRepository.refreshInTx(
            tx,
            userId,
            deviceOwnershipId,
            data,
            notificationProvider,
            now
        );
        await Promise.all([
            this.deviceRepository.refreshInTx(tx, deviceId, data, now),
            this.clearTokenFromOtherUsersInTx(
                tx,
                data.notificationToken,
                userId
            ),
        ]);

        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            {
                action: EnumActivityLogAction.userDeviceRefreshed,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }
}
