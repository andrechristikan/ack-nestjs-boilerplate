import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumMfaProcess } from '@modules/mfa/enums/mfa.enum';
import { MfaProcessPurgeExpiredUseCase } from '@modules/mfa/use-cases/mfa.process-purge-expired.use-case';
import { Job } from 'bullmq';

@QueueProcessor(EnumQueueName.mfa)
export class MfaProcessor extends OutboxProcessorBase {
    constructor(
        private readonly mfaProcessPurgeExpiredUseCase: MfaProcessPurgeExpiredUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumMfaProcess>
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumMfaProcess.purgeExpired:
                return await this.mfaProcessPurgeExpiredUseCase.execute();
            default:
                this.throwUnknownProcess(
                    'mfa.queue.error.unknownProcess',
                    job.name
                );
        }
    }
}
