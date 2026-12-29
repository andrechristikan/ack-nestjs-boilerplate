import { Job } from 'bullmq';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumOutboxProcess } from '@common/outbox/enums/outbox.enum';
import type { IOutboxQueueResponse } from '@common/outbox/interfaces/outbox.interface';

@QueueProcessor(EnumQueueName.outbox)
export class OutboxProcessor extends OutboxProcessorBase {
    protected async handle(
        job: Job<unknown, IQueueResponse, EnumOutboxProcess>
    ): Promise<IOutboxQueueResponse> {
        switch (job.name) {
            case EnumOutboxProcess.sweep: {
                const count = await this.outboxService.sweep();
                const message = this.messageService.setMessage(
                    'outbox.queue.sweep',
                    { properties: { count } }
                );

                return { message, count };
            }
            case EnumOutboxProcess.scrubExpired: {
                const count = await this.outboxService.scrubExpired();
                const message = this.messageService.setMessage(
                    'outbox.queue.scrubExpired',
                    { properties: { count } }
                );

                return { message, count };
            }
            default:
                this.throwUnknownProcess(
                    'outbox.queue.error.unknownProcess',
                    job.name
                );
        }
    }
}
