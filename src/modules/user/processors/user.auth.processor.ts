import { Job } from 'bullmq';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumUserAuthProcess } from '@modules/user/enums/user.enum';
import { UserProcessPurgeExpiredUseCase } from '@modules/user/use-cases/user.process-purge-expired.use-case';

@QueueProcessor(EnumQueueName.userAuth)
export class UserAuthProcessor extends OutboxProcessorBase {
    constructor(
        private readonly userProcessPurgeExpiredUseCase: UserProcessPurgeExpiredUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumUserAuthProcess>
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumUserAuthProcess.purgeExpired:
                return await this.userProcessPurgeExpiredUseCase.execute();
            default:
                this.throwUnknownProcess(
                    'user.queue.auth.error.unknownProcess',
                    job.name
                );
        }
    }
}
