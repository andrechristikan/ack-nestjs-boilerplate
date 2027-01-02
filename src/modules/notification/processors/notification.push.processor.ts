import {
    FirebaseMaxRateLimitPerDuration,
    FirebaseRateLimitDurationInMs,
} from '@common/firebase/constants/firebase.constant';
import type { INotificationPushSendPayload } from '@modules/notification/interfaces/notification.interface';
import { NotificationPushProcessSendUseCase } from '@modules/notification/use-cases/notification.push.process-send.use-case';
import { NotificationPushProcessCleanupStaleTokensUseCase } from '@modules/notification/use-cases/notification.push.process-cleanup-stale-tokens.use-case';
import { Job } from 'bullmq';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumNotificationPushProcess } from '@modules/notification/enums/notification.enum';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';

@QueueProcessor(EnumQueueName.notificationPush, {
    limiter: {
        max: FirebaseMaxRateLimitPerDuration,
        duration: FirebaseRateLimitDurationInMs,
    },
})
export class NotificationPushProcessor extends OutboxProcessorBase {
    constructor(
        private readonly notificationPushProcessSendUseCase: NotificationPushProcessSendUseCase,
        private readonly notificationPushProcessCleanupStaleTokensUseCase: NotificationPushProcessCleanupStaleTokensUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumNotificationPushProcess>,
        data: unknown,
        outboxId: string | null
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumNotificationPushProcess.send: {
                if (outboxId === null) {
                    this.throwUnrecoverable(
                        'notification.queue.error.outboxIdMissing'
                    );
                }

                return await this.notificationPushProcessSendUseCase.execute(
                    outboxId,
                    data as INotificationPushSendPayload
                );
            }
            case EnumNotificationPushProcess.cleanupStaleTokens:
                return await this.notificationPushProcessCleanupStaleTokensUseCase.execute();
            default:
                this.throwUnknownProcess(
                    'notification.queue.push.error.unknownProcess',
                    job.name
                );
        }
    }
}
