import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { MessageService } from '@common/message/services/message.service';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import { DeviceService } from '@modules/device/services/device.service';
import type { INotificationNotifyPayload } from '@modules/notification/interfaces/notification.interface';
import { NotificationService } from '@modules/notification/services/notification.service';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { UserService } from '@modules/user/services/user.service';
import { UserVerificationService } from '@modules/user/services/user.verification.service';
import { UserMobileNumberService } from '@modules/user/services/user.mobile-number.service';
import { EnumNotificationChannel } from '@generated/prisma-client/client';
import { Injectable } from '@nestjs/common';

@Injectable()
export class NotificationProcessUseCase implements IAppUseCase<
    [string, INotificationNotifyPayload],
    IQueueResponse
> {
    constructor(
        private readonly userService: UserService,
        private readonly userVerificationService: UserVerificationService,
        private readonly userMobileNumberService: UserMobileNumberService,
        private readonly deviceService: DeviceService,
        private readonly notificationService: NotificationService,
        private readonly notificationUtil: NotificationUtil,
        private readonly databaseService: DatabaseService,
        private readonly outboxService: OutboxService,
        private readonly databaseUtil: DatabaseUtil,
        private readonly messageService: MessageService
    ) {}

    async execute(
        outboxId: string,
        payload: INotificationNotifyPayload
    ): Promise<IQueueResponse> {
        const { kind, context, ...recorded } = payload;
        const properties = { process: kind };
        let { recipient, notificationId } = recorded;
        const isFresh = recorded.notificationId === null;
        const { snapshot } = context;
        if (recipient === null && snapshot !== null) {
            const channels = this.notificationUtil.resolveChannels(kind, []);
            const hasSms = channels.includes(EnumNotificationChannel.sms);
            let mobileNumbers: string[] = [];
            if (hasSms) {
                mobileNumbers =
                    await this.userMobileNumberService.getListVerifiedDialableByUser(
                        context.userId
                    );
            }
            recipient = this.notificationService.toSnapshotRecipientRecord(
                kind,
                context.userId,
                snapshot,
                mobileNumbers
            );
        } else if (recipient === null) {
            // Sequential by design: a write after its checks
            const [user, settings, tokens] = await Promise.all([
                this.userService.getOneActive(context.userId),
                this.notificationService.getListUserSetting(context.userId),
                this.deviceService.getNotificationTokens(context.userId),
            ]);
            if (!user) {
                const message = this.messageService.setMessage(
                    'notification.queue.error.noRecipient',
                    { properties }
                );

                return { message };
            }

            const channels = this.notificationUtil.resolveChannels(
                kind,
                settings
            );
            if (channels.length === 0) {
                const message = this.messageService.setMessage(
                    'notification.queue.error.noChannel',
                    { properties }
                );

                return { message };
            }

            let mobileNumbers: string[] = [];
            if (channels.includes(EnumNotificationChannel.sms)) {
                if (context.verificationId !== null) {
                    const mobileNumber =
                        await this.userVerificationService.getOneActiveMobileRecipient(
                            context.verificationId
                        );
                    mobileNumbers = mobileNumber === null ? [] : [mobileNumber];
                } else {
                    mobileNumbers =
                        await this.userMobileNumberService.getListVerifiedDialableByUser(
                            context.userId
                        );
                }
            }

            recipient = this.notificationService.toRecipientRecord(
                user,
                tokens,
                mobileNumbers,
                channels
            );
        }

        if (recorded.recipient === null || notificationId === null) {
            notificationId ??= this.databaseUtil.createId();
            await this.outboxService.replaceData(outboxId, {
                ...payload,
                recipient,
                notificationId,
            });
        }

        await this.databaseService.withTransaction(async tx =>
            this.notificationService.createInTx(
                tx,
                notificationId,
                kind,
                context,
                recipient,
                isFresh
            )
        );

        const message = this.messageService.setMessage(
            'notification.queue.notify',
            { properties }
        );

        return { message };
    }
}
