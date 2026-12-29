import type { INotificationNotifyPayload } from '@modules/notification/interfaces/notification.interface';
import { NotificationProcessUseCase } from '@modules/notification/use-cases/notification.process.use-case';
import { Job } from 'bullmq';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumNotificationProcess } from '@modules/notification/enums/notification.enum';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';

@QueueProcessor(EnumQueueName.notification)
export class NotificationProcessor extends OutboxProcessorBase {
    constructor(
        private readonly notificationProcessUseCase: NotificationProcessUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumNotificationProcess>,
        data: unknown,
        outboxId: string | null
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumNotificationProcess.notify: {
                if (outboxId === null) {
                    this.throwUnrecoverable(
                        'notification.queue.error.outboxIdMissing'
                    );
                }

                return await this.notificationProcessUseCase.execute(
                    outboxId,
                    data as INotificationNotifyPayload
                );
            }
            default:
                this.throwUnknownProcess(
                    'notification.queue.error.unknownProcess',
                    job.name
                );
        }
    }
}
