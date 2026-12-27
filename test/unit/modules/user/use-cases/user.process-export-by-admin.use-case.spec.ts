import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { DatabaseService } from '@common/database/services/database.service';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { FileService } from '@common/file/services/file.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { MessageService } from '@common/message/services/message.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import { QueueException } from '@common/queue/exceptions/queue.exception';
import { FileExceedMaxDataExportException } from '@common/file/exceptions/file.exceed-max-data-export.exception';
import type {
    IStorageSignedDownload,
    IStorageAsset,
} from '@common/storage/interfaces/storage.interface';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import {
    EnumActivityLogProcess,
    EnumActivityLogQueue,
} from '@modules/activity-log/enums/activity-log.enum';
import type {
    IActivityLogActorPayload,
    IActivityLogCreateManyEffect,
} from '@modules/activity-log/interfaces/activity-log.interface';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import {
    EnumStorageDisk,
    EnumActivityLogAction,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import {
    EnumNotificationKind,
    EnumNotificationProcess,
    EnumNotificationProcessResultStatus,
    EnumNotificationQueue,
} from '@modules/notification/enums/notification.enum';
import type { INotificationNotifyEffect } from '@modules/notification/interfaces/notification.interface';
import { NotificationQueue } from '@modules/notification/queues/notification.queue';
import type { IUserExportByAdminPayload } from '@modules/user/interfaces/user.interface';
import { UserImportService } from '@modules/user/services/user.import.service';
import { UserProcessExportByAdminUseCase } from '@modules/user/use-cases/user.process-export-by-admin.use-case';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { TestUnitUserConfigValues } from '@test/unit/helpers/test.unit.user.helper';
import {
    buildRequestLog,
    buildUser,
} from '@test/unit/helpers/test.unit.request.helper';

describe('UserProcessExportByAdminUseCase', () => {
    const userImportService: MockProxy<UserImportService> =
        mock<UserImportService>();
    const fileService: MockProxy<FileService> = mock<FileService>();
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const notificationQueue: MockProxy<NotificationQueue> =
        mock<NotificationQueue>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const messageService: MockProxy<MessageService> = mock<MessageService>();
    const tx = {} as IDatabaseTransactionClient;
    let useCase: UserProcessExportByAdminUseCase;
    let helperDateService: HelperDateService;

    const configValues: Record<string, unknown> = {
        ...TestUnitUserConfigValues,
        'storage.temporaryPath': 'temporary',
        'user.export.pathPattern':
            '{temporaryPath}/exports/users/{outboxId}.csv',
        'user.export.signedDownloadExpiresInMs': 86400000,
        'user.export.filename': 'users.csv',
    };
    const activityLog: IActivityLogActorPayload = {
        apiKeyId: 'api-key-1',
        actorUserId: 'admin-quill',
        workspaceId: null,
        requestLog: buildRequestLog(),
    };
    const payload: IUserExportByAdminPayload = {
        status: [EnumUserStatus.active],
        roleId: 'role-quill',
        countryId: null,
        activityLog,
        exported: null,
    };
    const key = 'temporary/exports/users/outbox-quill.csv';
    const stored: IStorageAsset = {
        key,
        contentType: 'text/csv',
        size: 8,
        disk: EnumStorageDisk.private,
        etag: null,
    };
    const presign: IStorageSignedDownload = {
        url: 'https://signed.example.com/export.csv',
        expiresInMs: 86400000,
    };
    const notifyEffect: INotificationNotifyEffect = {
        queue: EnumNotificationQueue.notification,
        name: EnumNotificationProcess.notify,
        data: {
            kind: EnumNotificationKind.processResult,
            context: {
                userId: 'entry',
                proceedBy: 'entry',
                snapshot: null,
                verificationId: null,
            },
            recipient: null,
            notificationId: null,
        },
        priority: EnumQueuePriority.medium,
        idempotencyKey: 'notify',
    };
    const activityEffect: IActivityLogCreateManyEffect = {
        queue: EnumActivityLogQueue.activityLog,
        name: EnumActivityLogProcess.createMany,
        data: { rows: [] },
        priority: EnumQueuePriority.low,
        idempotencyKey: 'activity',
    };
    const exportedUser = {
        ...buildUser('user-quill', 'quill@example.com'),
        photo: null,
    };

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
        messageService.setMessage.mockImplementation((path: string) => path);
        userImportService.exportByAdmin.mockResolvedValue([exportedUser]);
        fileService.writeCsv.mockReturnValue('id;email');
        storageObjectService.write.mockResolvedValue(stored);
        storageObjectService.signedDownload.mockResolvedValue(presign);
        notificationQueue.notifyEffect.mockReturnValue(notifyEffect);
        activityLogQueue.recordEffectFromPayload.mockReturnValue(
            activityEffect
        );
        databaseService.withTransaction.mockImplementation(async fn => fn(tx));

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserProcessExportByAdminUseCase,
                { provide: UserImportService, useValue: userImportService },
                { provide: FileService, useValue: fileService },
                {
                    provide: StorageObjectService,
                    useValue: storageObjectService,
                },
                { provide: ActivityLogQueue, useValue: activityLogQueue },
                { provide: NotificationQueue, useValue: notificationQueue },
                { provide: DatabaseService, useValue: databaseService },
                { provide: OutboxService, useValue: outboxService },
                { provide: MessageService, useValue: messageService },
                HelperStringService,
                HelperDateService,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(configValues),
                },
            ],
        }).compile();
        useCase = module.get(UserProcessExportByAdminUseCase);
        helperDateService = module.get(HelperDateService);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('execute', () => {
        it('writes the csv at the deterministic export key on the private disk', async () => {
            await useCase.execute('outbox-quill', payload);

            expect(userImportService.exportByAdmin).toHaveBeenCalledWith(
                [EnumUserStatus.active],
                'role-quill',
                null
            );
            expect(storageObjectService.write).toHaveBeenCalledWith(
                { key, disk: EnumStorageDisk.private },
                Buffer.from('id;email'),
                'text/csv'
            );
        });

        it('maps each photo through the storage view and hands its url, or null, to the csv rows', async () => {
            const photo = {
                key: 'photo-profile/user-ember/photo.png',
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                size: 1024,
                etag: null,
            };
            const withPhoto = { ...exportedUser, id: 'user-ember', photo };
            userImportService.exportByAdmin.mockResolvedValue([
                withPhoto,
                exportedUser,
            ]);
            storageObjectService.toAssetView
                .mockReturnValueOnce({
                    key: photo.key,
                    contentType: photo.contentType,
                    size: photo.size,
                    url: 'https://cdn.example.com/photo.png',
                })
                .mockReturnValueOnce(null);

            await useCase.execute('outbox-quill', payload);

            expect(storageObjectService.toAssetView).toHaveBeenNthCalledWith(
                1,
                photo
            );
            expect(storageObjectService.toAssetView).toHaveBeenNthCalledWith(
                2,
                null
            );
            expect(fileService.writeCsv).toHaveBeenCalledWith([
                expect.objectContaining({
                    id: 'user-ember',
                    photo: 'https://cdn.example.com/photo.png',
                }),
                expect.objectContaining({ id: exportedUser.id, photo: null }),
            ]);
        });

        it('writes the same key when the same outbox row retries', async () => {
            await useCase.execute('outbox-quill', payload);
            await useCase.execute('outbox-quill', payload);

            expect(storageObjectService.write).toHaveBeenCalledTimes(2);
            expect(storageObjectService.write).toHaveBeenNthCalledWith(
                2,
                { key, disk: EnumStorageDisk.private },
                Buffer.from('id;email'),
                'text/csv'
            );
        });

        it('presigns the key for the configured lifetime and file name, with no disposition', async () => {
            await useCase.execute('outbox-quill', payload);

            expect(storageObjectService.signedDownload).toHaveBeenCalledWith(
                stored,
                { expiresInMs: 86400000, filename: 'users.csv' }
            );
            expect(storageObjectService.signedDownload).toHaveBeenCalledWith(
                stored,
                expect.not.objectContaining({ disposition: expect.anything() })
            );
        });

        it('adds the notification and the activity entry and records exported in one transaction, then answers', async () => {
            const response = await useCase.execute('outbox-quill', payload);

            expect(response).toEqual({
                message: 'user.queue.exportByAdmin',
                exported: 1,
            });
            expect(databaseService.withTransaction).toHaveBeenCalledTimes(1);
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'user.processResult.exportByAdmin.success.description',
                { properties: { count: 1 } }
            );
            expect(notificationQueue.notifyEffect).toHaveBeenCalledWith(
                EnumNotificationKind.processResult,
                {
                    userId: 'admin-quill',
                    proceedBy: 'admin-quill',
                    reference: 'outbox-quill',
                    status: EnumNotificationProcessResultStatus.success,
                    title: 'user.processResult.exportByAdmin.success.title',
                    description:
                        'user.processResult.exportByAdmin.success.description',
                    link: 'https://signed.example.com/export.csv',
                    linkExpiredAt: '2026-03-02T00:00:00.000Z',
                }
            );
            expect(
                activityLogQueue.recordEffectFromPayload
            ).toHaveBeenCalledWith(activityLog, {
                action: EnumActivityLogAction.adminUserExported,
                metadata: { count: 1 },
            });
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                notifyEffect,
                activityEffect,
            ]);
            expect(outboxService.replaceDataInTx).toHaveBeenCalledWith(
                tx,
                'outbox-quill',
                { ...payload, exported: 1 }
            );
        });

        it('returns the recorded count and calls nothing when exported is set', async () => {
            const now = vi.spyOn(helperDateService, 'now');

            const response = await useCase.execute('outbox-quill', {
                ...payload,
                exported: 4,
            });

            expect(response).toEqual({
                message: 'user.queue.exportByAdmin',
                exported: 4,
            });
            expect(userImportService.exportByAdmin).not.toHaveBeenCalled();
            expect(storageObjectService.write).not.toHaveBeenCalled();
            expect(storageObjectService.signedDownload).not.toHaveBeenCalled();
            expect(now).not.toHaveBeenCalled();
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('throws a fatal QueueException and opens no transaction when the write rejects', async () => {
            storageObjectService.write.mockRejectedValue(new Error('s3'));

            const attempt = useCase.execute('outbox-quill', payload);

            await expect(attempt).rejects.toBeInstanceOf(QueueException);
            await expect(attempt).rejects.toMatchObject({
                message: 'user.queue.error.exportFailed',
                isFatal: true,
            });
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('throws a fatal QueueException and opens no transaction when the read rejects with a plain error', async () => {
            userImportService.exportByAdmin.mockRejectedValue(new Error('db'));

            const attempt = useCase.execute('outbox-quill', payload);

            await expect(attempt).rejects.toBeInstanceOf(QueueException);
            await expect(attempt).rejects.toMatchObject({
                message: 'user.queue.error.exportFailed',
                isFatal: true,
            });
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('rethrows an AppBaseException from the read as is', async () => {
            const failure = new FileExceedMaxDataExportException();
            userImportService.exportByAdmin.mockRejectedValue(failure);

            await expect(useCase.execute('outbox-quill', payload)).rejects.toBe(
                failure
            );
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });
    });
});
