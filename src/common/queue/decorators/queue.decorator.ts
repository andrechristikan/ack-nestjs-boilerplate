import { Processor } from '@nestjs/bullmq';
import type { IQueueProcessorOptions } from '@common/queue/interfaces/queue.interface';
import type { EnumQueueName } from '@generated/prisma-client/client';

/** @public */
export function QueueProcessor(
    name: EnumQueueName,
    options?: IQueueProcessorOptions
): ClassDecorator {
    return Processor({ name }, { ...options });
}
