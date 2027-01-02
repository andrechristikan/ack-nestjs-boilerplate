import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { DatabaseService } from '@common/database/services/database.service';
import { FileService } from '@common/file/services/file.service';
import { FileExtensionContract } from '@common/file/contracts/file.extension.contract';
import { EnumFileExtension } from '@common/file/enums/file.enum';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { MessageService } from '@common/message/services/message.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { QueueException } from '@common/queue/exceptions/queue.exception';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import {
    EnumActivityLogAction,
    EnumStorageDisk,
} from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import {
    EnumNotificationKind,
    EnumNotificationProcessResultStatus,
} from '@modules/notification/enums/notification.enum';
import { NotificationQueue } from '@modules/notification/queues/notification.queue';
import type {
    IUserExport,
    IUserExportByAdminPayload,
    IUserExportByAdminQueueResponse,
    IUserExportUploaded,
} from '@modules/user/interfaces/user.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UserProcessExportByAdminUseCase implements IAppUseCase<
    [string, IUserExportByAdminPayload],
    IUserExportByAdminQueueResponse
> {
    private readonly temporaryPath: string;
    private readonly pathPattern: string;
    private readonly signedDownloadExpiresInMs: number;
    private readonly filename: string;

    constructor(
        private readonly userImportService: UserImportService,
        private readonly fileService: FileService,
        private readonly storageObjectService: StorageObjectService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly notificationQueue: NotificationQueue,
        private readonly databaseService: DatabaseService,
        private readonly outboxService: OutboxService,
        private readonly helperDateService: HelperDateService,
        private readonly helperStringService: HelperStringService,
        private readonly messageService: MessageService,
        private readonly configService: ConfigService
    ) {
        this.temporaryPath = this.configService.get<string>(
            'storage.temporaryPath'
        )!;
        this.pathPattern = this.configService.get<string>(
            'user.export.pathPattern'
        )!;
        this.signedDownloadExpiresInMs = this.configService.get<number>(
            'user.export.signedDownloadExpiresInMs'
        )!;
        this.filename = this.configService.get<string>('user.export.filename')!;
    }

    private async uploadExport(
        outboxId: string,
        { status, roleId, countryId }: IUserExportByAdminPayload
    ): Promise<IUserExportUploaded> {
        const users = await this.userImportService.exportByAdmin(
            status,
            roleId,
            countryId
        );
        const rows: IUserExport[] = users.map(user => {
            const photo = this.storageObjectService.toAssetView(user.photo);
            return {
                id: user.id,
                createdAt: user.createdAt,
                createdBy: user.createdBy,
                updatedAt: user.updatedAt,
                updatedBy: user.updatedBy,
                deletedAt: user.deletedAt,
                deletedBy: user.deletedBy,
                name: user.name,
                username: user.username,
                isVerified: user.isVerified,
                verifiedAt: user.verifiedAt,
                email: user.email,
                roleId: user.roleId,
                status: user.status,
                countryId: user.countryId,
                photo: photo?.url ?? null,
                role: user.role.name,
            };
        });
        const csv = this.fileService.writeCsv<IUserExport>(rows);
        const file = Buffer.from(csv);
        const key = this.helperStringService.fillPattern(this.pathPattern, {
            temporaryPath: this.temporaryPath,
            outboxId,
        });
        const asset = await this.storageObjectService.write(
            { disk: EnumStorageDisk.private, key },
            file,
            FileExtensionContract[EnumFileExtension.csv].mediaType
        );
        const presign = await this.storageObjectService.signedDownload(asset, {
            expiresInMs: this.signedDownloadExpiresInMs,
            filename: this.filename,
        });

        const now = this.helperDateService.now();
        const lifetime = this.helperDateService.createDuration({
            milliseconds: this.signedDownloadExpiresInMs,
        });
        const expiresAt = this.helperDateService.forward(now, lifetime);
        const expiredAt = this.helperDateService.formatToIso(expiresAt);

        return { count: rows.length, link: presign.url, expiredAt };
    }

    async execute(
        outboxId: string,
        payload: IUserExportByAdminPayload
    ): Promise<IUserExportByAdminQueueResponse> {
        const { activityLog, exported: recorded } = payload;
        const message = this.messageService.setMessage(
            'user.queue.exportByAdmin'
        );
        if (recorded !== null) {
            return { message, exported: recorded };
        }

        let uploaded: IUserExportUploaded;
        try {
            uploaded = await this.uploadExport(outboxId, payload);
        } catch (error: unknown) {
            if (
                error instanceof AppBaseException ||
                error instanceof QueueException
            ) {
                throw error;
            }

            const message = this.messageService.setMessage(
                'user.queue.error.exportFailed'
            );

            throw new QueueException(message, true, error);
        }

        const { count, link, expiredAt } = uploaded;
        const title = this.messageService.setMessage(
            'user.processResult.exportByAdmin.success.title'
        );
        const description = this.messageService.setMessage(
            'user.processResult.exportByAdmin.success.description',
            { properties: { count } }
        );
        await this.databaseService.withTransaction(async tx => {
            const notification = this.notificationQueue.notifyEffect(
                EnumNotificationKind.processResult,
                {
                    userId: activityLog.actorUserId,
                    proceedBy: activityLog.actorUserId,
                    reference: outboxId,
                    status: EnumNotificationProcessResultStatus.success,
                    title,
                    description,
                    link,
                    linkExpiredAt: expiredAt,
                }
            );
            const entry = this.activityLogQueue.recordEffectFromPayload(
                activityLog,
                {
                    action: EnumActivityLogAction.adminUserExported,
                    metadata: { count },
                }
            );
            await Promise.all([
                this.outboxService.addManyInTx(tx, [notification, entry]),
                this.outboxService.replaceDataInTx(tx, outboxId, {
                    ...payload,
                    exported: count,
                }),
            ]);
        });

        return { message, exported: count };
    }
}
