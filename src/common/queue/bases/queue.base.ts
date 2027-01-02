import { Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import type { JobSchedulerJson, Queue } from 'bullmq';
import type { IOutboxDispatchRow } from '@common/outbox/interfaces/outbox.interface';
import { QueuePendingRunStates } from '@common/queue/constants/queue.constant';
import { EnumQueueJobState } from '@common/queue/enums/queue.enum';
import type {
    IQueueJobState,
    IQueueScheduler,
} from '@common/queue/interfaces/queue.interface';

export abstract class QueueBase implements OnModuleInit {
    private readonly logger = new Logger(QueueBase.name);

    constructor(protected readonly queue: Queue) {
        this.registerErrorListener();
    }

    private registerErrorListener(): void {
        this.queue.on('error', (error: Error) => this.onError(error));
    }

    private onError(error: Error): void {
        this.logger.warn(error, 'Queue error');
    }

    private async upsertWhenStale(scheduler: IQueueScheduler): Promise<void> {
        const upToDate = await this.isUpToDate(scheduler);
        if (upToDate) {
            return;
        }

        await this.queue.upsertJobScheduler(
            scheduler.id,
            scheduler.repeat,
            scheduler.template
        );
    }

    private async isUpToDate(scheduler: IQueueScheduler): Promise<boolean> {
        const found = await this.queue.getJobScheduler(scheduler.id);
        const held = found ?? null;
        if (held === null) {
            return false;
        }

        const matches = this.matchesDeclaration(held, scheduler);
        if (!matches) {
            return false;
        }

        return this.hasPendingRun(held);
    }

    private matchesDeclaration(
        held: JobSchedulerJson,
        { repeat, template }: IQueueScheduler
    ): boolean {
        return (
            held.name === template.name &&
            (held.pattern ?? null) === (repeat.pattern ?? null) &&
            (held.every ?? null) === (repeat.every ?? null) &&
            (held.tz ?? null) === (repeat.tz ?? null) &&
            isDeepStrictEqual(held.template?.data ?? {}, template.data) &&
            isDeepStrictEqual(held.template?.opts ?? {}, {
                ...this.queue.defaultJobOptions,
                ...template.opts,
            })
        );
    }

    private async hasPendingRun({
        key,
        next,
    }: JobSchedulerJson): Promise<boolean> {
        const nextMillis = next ?? null;
        if (nextMillis === null) {
            return false;
        }

        const state = await this.queue.getJobState(
            `repeat:${key}:${nextMillis}`
        );

        return QueuePendingRunStates.has(state);
    }

    protected schedulers(): IQueueScheduler[] {
        return [];
    }

    /** Upserts a declared scheduler only when it is missing, differs from its declaration, or holds no pending run, then removes every other scheduler of the queue. */
    async onModuleInit(): Promise<void> {
        const schedulers = this.schedulers();
        await Promise.all(
            schedulers.map(scheduler => this.upsertWhenStale(scheduler))
        );

        const held = await this.queue.getJobSchedulers();
        const declaredIds = new Set(schedulers.map(({ id }) => id));
        const staleKeys = held
            .map(({ key }) => key)
            .filter(key => !declaredIds.has(key));
        await Promise.all(
            staleKeys.map(key => this.queue.removeJobScheduler(key))
        );

        for (const key of staleKeys) {
            this.logger.log(
                { queue: this.queue.name, scheduler: key },
                'Stale job scheduler removed'
            );
        }
    }

    /** Adds one job per row in one addBulk, the row's idempotency key as jobId; a rejection reaches the caller. */
    async enqueue(rows: IOutboxDispatchRow[]): Promise<void> {
        await this.queue.addBulk(
            rows.map(row => ({
                name: row.name,
                data: { outboxId: row.id },
                opts: { jobId: row.idempotencyKey, priority: row.priority },
            }))
        );
    }

    /** The state, attempts, and failed reason of the job with that id; null when the job does not exist. */
    async getJobState(jobId: string): Promise<IQueueJobState | null> {
        const found = await this.queue.getJob(jobId);
        const job = found ?? null;
        if (job === null) {
            return null;
        }

        const state = await job.getState();

        return {
            state: state as EnumQueueJobState,
            attemptsMade: job.attemptsMade,
            failedReason: job.failedReason ?? null,
        };
    }
}
