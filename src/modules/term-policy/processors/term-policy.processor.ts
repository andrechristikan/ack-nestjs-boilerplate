import type {
    ITermPolicyBulkQueuePayload,
    ITermPolicyDeleteContentPayload,
    ITermPolicyPublishPayload,
} from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyProcessDeleteContentUseCase } from '@modules/term-policy/use-cases/term-policy.process-delete-content.use-case';
import { TermPolicyProcessPublishUseCase } from '@modules/term-policy/use-cases/term-policy.process-publish.use-case';
import { Job } from 'bullmq';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumTermPolicyProcess } from '@modules/term-policy/enums/term-policy.enum';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';

@QueueProcessor(EnumQueueName.termPolicy)
export class TermPolicyProcessor extends OutboxProcessorBase {
    constructor(
        private readonly termPolicyProcessDeleteContentUseCase: TermPolicyProcessDeleteContentUseCase,
        private readonly termPolicyProcessPublishUseCase: TermPolicyProcessPublishUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumTermPolicyProcess>,
        data: unknown
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumTermPolicyProcess.deleteContent:
                return await this.termPolicyProcessDeleteContentUseCase.execute(
                    data as ITermPolicyDeleteContentPayload
                );
            case EnumTermPolicyProcess.publish:
                return await this.termPolicyProcessPublishUseCase.execute(
                    data as ITermPolicyBulkQueuePayload<ITermPolicyPublishPayload>
                );
            default:
                this.throwUnknownProcess(
                    'termPolicy.queue.error.unknownProcess',
                    job.name
                );
        }
    }
}
