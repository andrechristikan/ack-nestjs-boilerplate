import { QueueBase } from '@common/queue/bases/queue.base';
import { EnumQueueName } from '@generated/prisma-client/client';
import { EnumCacheProcess } from '@common/cache/enums/cache.enum';
import type { ICacheInvalidateEffect } from '@common/cache/interfaces/cache.interface';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';

@Injectable()
export class CacheQueue extends QueueBase {
    constructor(
        @InjectQueue(EnumQueueName.cache)
        protected override readonly queue: Queue
    ) {
        super(queue);
    }

    invalidateEffect(keys: string[]): ICacheInvalidateEffect {
        return {
            queue: EnumQueueName.cache,
            name: EnumCacheProcess.invalidate,
            data: { keys },
            priority: EnumQueuePriority.high,
            idempotencyKey: null,
        };
    }
}
