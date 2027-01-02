import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumAnalyticProcess } from '@modules/analytic/enums/analytic.enum';
import type { IAnalyticRefreshSnapshotPayload } from '@modules/analytic/interfaces/analytic.interface';
import { AnalyticProcessRefreshSnapshotUseCase } from '@modules/analytic/use-cases/analytic.process-refresh-snapshot.use-case';
import { Job } from 'bullmq';

@QueueProcessor(EnumQueueName.analytic)
export class AnalyticProcessor extends OutboxProcessorBase {
    constructor(
        private readonly analyticProcessRefreshSnapshotUseCase: AnalyticProcessRefreshSnapshotUseCase
    ) {
        super();
    }

    protected async handle(
        job: Job<unknown, IQueueResponse, EnumAnalyticProcess>,
        data: unknown
    ): Promise<IQueueResponse> {
        switch (job.name) {
            case EnumAnalyticProcess.refreshSnapshot:
                return await this.analyticProcessRefreshSnapshotUseCase.execute(
                    data as IAnalyticRefreshSnapshotPayload
                );
            default:
                this.throwUnknownProcess(
                    'analytic.queue.error.unknownProcess',
                    job.name
                );
        }
    }
}
