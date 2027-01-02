import { QueueBase } from '@common/queue/bases/queue.base';
import { NotificationKindContract } from '@modules/notification/contracts/notification.kind.contract';
import {
    EnumNotificationKind,
    EnumNotificationSmsProcess,
} from '@modules/notification/enums/notification.enum';
import { EnumQueueName } from '@generated/prisma-client/client';
import type {
    INotificationRecipientRecord,
    INotificationSealedData,
    INotificationSmsSendEffect,
} from '@modules/notification/interfaces/notification.interface';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';

@Injectable()
export class NotificationSmsQueue extends QueueBase {
    constructor(
        @InjectQueue(EnumQueueName.notificationSms)
        protected override readonly queue: Queue,
        private readonly notificationUtil: NotificationUtil
    ) {
        super(queue);
    }

    sendEffect(
        kind: EnumNotificationKind,
        notificationId: string,
        context: INotificationSealedData,
        { userId, username }: INotificationRecipientRecord,
        encryptedMobileNumber: string
    ): INotificationSmsSendEffect {
        const { queuePriority } = NotificationKindContract[kind];
        const idempotencyKey = this.notificationUtil.toStepKey(
            notificationId,
            EnumNotificationSmsProcess.send
        );

        return {
            queue: EnumQueueName.notificationSms,
            name: EnumNotificationSmsProcess.send,
            data: {
                kind,
                notificationId,
                userId,
                username,
                encryptedMobileNumber,
                context,
                completedSteps: [],
            },
            priority: queuePriority,
            idempotencyKey,
        };
    }
}
