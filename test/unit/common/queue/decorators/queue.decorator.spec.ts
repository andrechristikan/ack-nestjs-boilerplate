import type { Type } from '@nestjs/common';
import { QueueProcessor } from '@common/queue/decorators/queue.decorator';
import type { IQueueProcessorOptions } from '@common/queue/interfaces/queue.interface';

describe('queue.decorator', () => {
    describe('QueueProcessor', () => {
        const ProcessorMetaKey = 'bullmq:processor_metadata';
        const WorkerMetaKey = 'bullmq:worker_metadata';

        it('registers the processor under the queue name with empty worker options when none are given', () => {
            const target = {} as Type<unknown>;

            QueueProcessor('notification')(target);

            expect(Reflect.getMetadata(ProcessorMetaKey, target)).toEqual({
                name: 'notification',
            });
            expect(Reflect.getMetadata(WorkerMetaKey, target)).toEqual({});
        });

        it('passes the given worker options through with no connection', () => {
            const target = {} as Type<unknown>;
            const options: IQueueProcessorOptions = { concurrency: 5 };

            QueueProcessor('workspace', options)(target);

            expect(Reflect.getMetadata(ProcessorMetaKey, target)).toEqual({
                name: 'workspace',
            });
            expect(Reflect.getMetadata(WorkerMetaKey, target)).toEqual({
                concurrency: 5,
            });
        });
    });
});
