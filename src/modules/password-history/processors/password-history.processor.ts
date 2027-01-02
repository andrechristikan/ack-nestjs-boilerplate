import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumPasswordHistoryProcess } from '@modules/password-history/enums/password-history.enum';
import { PasswordHistoryProcessPurgeExpiredUseCase } from '@modules/password-history/use-cases/password-history.process-purge-expired.use-case';
import { Job } from 'bullmq';

@QueueProcessor(EnumQueueName.passwordHistory)
export class PasswordHistoryProcessor extends OutboxProcessorBase {
    constructor(
        private readonly passwordHistoryProcessPurgeExpiredUseCase: PasswordHistoryProcessPurgeExpiredUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumPasswordHistoryProcess>
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumPasswordHistoryProcess.purgeExpired:
                return await this.passwordHistoryProcessPurgeExpiredUseCase.execute();
            default:
                this.throwUnknownProcess(
                    'passwordHistory.queue.error.unknownProcess',
                    job.name
                );
        }
    }
}
