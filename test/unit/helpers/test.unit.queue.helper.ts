import type { ConfigService } from '@nestjs/config';
import type { Job, JobSchedulerJson, Queue } from 'bullmq';
import { EnumOutboxStatus } from '@generated/prisma-client/client';
import type { Outbox } from '@generated/prisma-client/client';
import type { Mock } from 'vitest';
import type { MessageService } from '@common/message/services/message.service';
import type { SentryService } from '@common/sentry/services/sentry.service';
import type { OutboxService } from '@common/outbox/services/outbox.service';
import { QueueBase } from '@common/queue/bases/queue.base';
import type { IQueueScheduler } from '@common/queue/interfaces/queue.interface';
import { OutboxProcessorBase } from '@common/outbox/bases/outbox.processor.base';
import type { EnumQueuePriority } from '@common/queue/enums/queue.enum';

export function buildProcessorJob(overrides: Partial<Job>): Job {
    return {
        id: 'job-1',
        name: 'testJob',
        attemptsMade: 0,
        opts: { attempts: 3 },
        log: vi.fn().mockResolvedValue(1),
        ...overrides,
    } as unknown as Job;
}

export interface IOutboxProcessorDoubles {
    processor: OutboxProcessorBase;
    handle: Mock;
}

export function buildOutboxProcessor(
    sentryService: SentryService,
    messageService: MessageService,
    outboxService: OutboxService,
    configService: ConfigService
): IOutboxProcessorDoubles {
    const handle = vi.fn();
    const processor = Object.assign(
        Reflect.construct(OutboxProcessorBase, []),
        {
            sentryService,
            messageService,
            outboxService,
            configService,
            handle,
        }
    );

    return { processor, handle };
}

export function buildOutboxRow(
    id: string,
    priority: EnumQueuePriority
): Outbox {
    return {
        id,
        queue: 'session',
        name: `job-${id}`,
        data: {},
        priority,
        idempotencyKey: `key-${id}`,
        status: EnumOutboxStatus.pending,
        attempts: 0,
        lastError: null,
        enqueuedAt: null,
        sweptAt: null,
        completedAt: null,
        failedAt: null,
        scrubbedAt: null,
        createdAt: new Date('2026-11-11T09:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-11-11T09:00:00.000Z'),
        updatedBy: null,
    };
}

export function buildSchedulingQueue(
    queue: Queue,
    declared: IQueueScheduler[]
): QueueBase {
    const subject: QueueBase = Reflect.construct(QueueBase, [queue]);

    return Object.assign(subject, {
        schedulers: vi.fn().mockReturnValue(declared),
    });
}

export function buildHeldScheduler(key: string): JobSchedulerJson {
    return { key, name: `${key}Job` };
}
