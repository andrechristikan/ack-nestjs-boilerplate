import { Job } from 'bullmq';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import type { INotificationSmsSendPayload } from '@modules/notification/interfaces/notification.interface';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumNotificationSmsProcess } from '@modules/notification/enums/notification.enum';
import { NotificationSmsProcessSendUseCase } from '@modules/notification/use-cases/notification.sms.process-send.use-case';

@QueueProcessor(EnumQueueName.notificationSms)
export class NotificationSmsProcessor extends OutboxProcessorBase {
    constructor(
        private readonly notificationSmsProcessSendUseCase: NotificationSmsProcessSendUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumNotificationSmsProcess>,
        data: unknown,
        outboxId: string | null
    ): Promise<IQueueResponse> {
        const jobName = job.name;
        switch (jobName) {
            case EnumNotificationSmsProcess.send: {
                if (outboxId === null) {
                    this.throwUnrecoverable(
                        'notification.queue.error.outboxIdMissing'
                    );
                }

                return await this.notificationSmsProcessSendUseCase.execute(
                    outboxId,
                    data as INotificationSmsSendPayload
                );
            }

            default:
                this.throwUnknownProcess(
                    'notification.queue.sms.error.unknownProcess',
                    job.name
                );
        }
    }
}
