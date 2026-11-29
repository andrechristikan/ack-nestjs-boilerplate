import { Logger } from '@nestjs/common';
import type { Job, JobSchedulerJson, Queue, QueueListener } from 'bullmq';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { QueueBase } from '@common/queue/bases/queue.base';
import {
    EnumQueueJobState,
    EnumQueuePriority,
} from '@common/queue/enums/queue.enum';
import type { IQueueScheduler } from '@common/queue/interfaces/queue.interface';
import {
    buildHeldScheduler,
    buildOutboxRow,
    buildSchedulingQueue,
} from '@test/unit/helpers/test.unit.queue.helper';

describe('QueueBase', () => {
    const queue: MockProxy<Queue> = mock<Queue>({
        name: 'test-queue',
        defaultJobOptions: { attempts: 3 },
    });
    const alpha: IQueueScheduler = {
        id: 'alpha',
        repeat: { pattern: '0 * * * *' },
        template: { name: 'alphaJob', data: { a: 1 }, opts: { priority: 1 } },
    };
    const beta: IQueueScheduler = {
        id: 'beta',
        repeat: { every: 1000 },
        template: { name: 'betaJob', data: {}, opts: {} },
    };
    const storedAlpha: JobSchedulerJson = {
        key: 'alpha',
        name: 'alphaJob',
        pattern: '0 * * * *',
        next: 1000,
        template: { data: { a: 1 }, opts: { attempts: 3, priority: 1 } },
    };
    const storedBeta: JobSchedulerJson = {
        key: 'beta',
        name: 'betaJob',
        every: 1000,
        next: 2000,
        template: { opts: { attempts: 3 } },
    };
    let errorListener: QueueListener['error'] | null = null;
    let subject: QueueBase;

    beforeEach(() => {
        errorListener = null;
        queue.on.mockImplementation((_event, listener) => {
            errorListener = listener as QueueListener['error'];

            return queue;
        });
        subject = Reflect.construct(QueueBase, [queue]);
    });

    describe('constructor', () => {
        it('registers one error listener on the queue', () => {
            expect(queue.on).toHaveBeenCalledTimes(1);
            expect(queue.on).toHaveBeenCalledWith(
                'error',
                expect.any(Function)
            );
        });

        it('logs a warning for a connection error raised on the queue', () => {
            const warn = vi.spyOn(Logger.prototype, 'warn');
            const error = new Error('connect ECONNREFUSED 127.0.0.1:6379');

            expect(errorListener).not.toBeNull();
            expect(() => errorListener?.(error)).not.toThrow();
            expect(warn).toHaveBeenCalledWith(error, 'Queue error');
        });

        it('logs a warning for any other error raised on the queue', () => {
            const warn = vi.spyOn(Logger.prototype, 'warn');
            const error = new Error('queue failure');

            expect(errorListener).not.toBeNull();
            expect(() => errorListener?.(error)).not.toThrow();
            expect(warn).toHaveBeenCalledWith(error, 'Queue error');
        });
    });

    describe('onModuleInit', () => {
        it('upserts each declared scheduler with its id, repeat, and template when the queue holds none', async () => {
            queue.getJobScheduler.mockResolvedValue(undefined);
            queue.getJobSchedulers.mockResolvedValue([]);

            await buildSchedulingQueue(queue, [alpha, beta]).onModuleInit();

            expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(2);
            expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
                'alpha',
                alpha.repeat,
                alpha.template
            );
            expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
                'beta',
                beta.repeat,
                beta.template
            );
        });

        it('leaves a declared scheduler alone when its stored copy matches and its pending run is delayed', async () => {
            queue.getJobScheduler.mockImplementation(async id =>
                id === 'alpha' ? storedAlpha : storedBeta
            );
            queue.getJobState.mockResolvedValue('delayed');
            queue.getJobSchedulers.mockResolvedValue([storedAlpha, storedBeta]);

            await buildSchedulingQueue(queue, [alpha, beta]).onModuleInit();

            expect(queue.getJobState).toHaveBeenCalledWith('repeat:alpha:1000');
            expect(queue.getJobState).toHaveBeenCalledWith('repeat:beta:2000');
            expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
        });

        it.each(['waiting', 'prioritized', 'active'] as const)(
            'leaves a matching scheduler alone when its pending run is %s',
            async state => {
                queue.getJobScheduler.mockResolvedValue(storedAlpha);
                queue.getJobState.mockResolvedValue(state);
                queue.getJobSchedulers.mockResolvedValue([storedAlpha]);

                await buildSchedulingQueue(queue, [alpha]).onModuleInit();

                expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
            }
        );

        it.each(['completed', 'failed', 'unknown'] as const)(
            'upserts a matching scheduler whose pending run is %s',
            async state => {
                queue.getJobScheduler.mockResolvedValue(storedAlpha);
                queue.getJobState.mockResolvedValue(state);
                queue.getJobSchedulers.mockResolvedValue([storedAlpha]);

                await buildSchedulingQueue(queue, [alpha]).onModuleInit();

                expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(1);
                expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
                    'alpha',
                    alpha.repeat,
                    alpha.template
                );
            }
        );

        it('upserts a matching scheduler that holds no next run without reading a job state', async () => {
            queue.getJobScheduler.mockResolvedValue({
                key: 'alpha',
                name: 'alphaJob',
                pattern: '0 * * * *',
                template: {
                    data: { a: 1 },
                    opts: { attempts: 3, priority: 1 },
                },
            });
            queue.getJobSchedulers.mockResolvedValue([storedAlpha]);

            await buildSchedulingQueue(queue, [alpha]).onModuleInit();

            expect(queue.getJobState).not.toHaveBeenCalled();
            expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(1);
        });

        it.each<[string, JobSchedulerJson]>([
            ['pattern', { ...storedAlpha, pattern: '5 * * * *' }],
            [
                'every',
                {
                    key: 'alpha',
                    name: 'alphaJob',
                    every: 5000,
                    next: 1000,
                    template: storedAlpha.template ?? {},
                },
            ],
            ['tz', { ...storedAlpha, tz: 'Asia/Jakarta' }],
            ['name', { ...storedAlpha, name: 'otherJob' }],
            [
                'template data',
                {
                    ...storedAlpha,
                    template: {
                        data: { a: 2 },
                        opts: { attempts: 3, priority: 1 },
                    },
                },
            ],
            [
                'template opts',
                {
                    ...storedAlpha,
                    template: {
                        data: { a: 1 },
                        opts: { attempts: 5, priority: 1 },
                    },
                },
            ],
            [
                'template opts missing a default',
                {
                    ...storedAlpha,
                    template: { data: { a: 1 }, opts: { priority: 1 } },
                },
            ],
            [
                'template',
                {
                    key: 'alpha',
                    name: 'alphaJob',
                    pattern: '0 * * * *',
                    next: 1000,
                },
            ],
        ])(
            'upserts a scheduler whose stored %s differs from its declaration',
            async (_field, stored) => {
                queue.getJobScheduler.mockResolvedValue(stored);
                queue.getJobState.mockResolvedValue('delayed');
                queue.getJobSchedulers.mockResolvedValue([storedAlpha]);

                await buildSchedulingQueue(queue, [alpha]).onModuleInit();

                expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(1);
                expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
                    'alpha',
                    alpha.repeat,
                    alpha.template
                );
            }
        );

        it('upserts only the scheduler that changed when two are declared', async () => {
            queue.getJobScheduler.mockImplementation(async id =>
                id === 'alpha' ? storedAlpha : { ...storedBeta, every: 9 }
            );
            queue.getJobState.mockResolvedValue('delayed');
            queue.getJobSchedulers.mockResolvedValue([storedAlpha, storedBeta]);

            await buildSchedulingQueue(queue, [alpha, beta]).onModuleInit();

            expect(queue.upsertJobScheduler).toHaveBeenCalledTimes(1);
            expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
                'beta',
                beta.repeat,
                beta.template
            );
        });

        it('treats a stored scheduler holding no data and no opts as an empty template', async () => {
            const bare: IQueueScheduler = {
                id: 'bare',
                repeat: { every: 1000 },
                template: { name: 'bareJob', data: {}, opts: {} },
            };
            const bareQueue: MockProxy<Queue> = mock<Queue>({
                name: 'test-queue',
                defaultJobOptions: {},
            });
            bareQueue.getJobScheduler.mockResolvedValue({
                key: 'bare',
                name: 'bareJob',
                every: 1000,
                next: 3000,
            });
            bareQueue.getJobState.mockResolvedValue('delayed');
            bareQueue.getJobSchedulers.mockResolvedValue([]);

            await buildSchedulingQueue(bareQueue, [bare]).onModuleInit();

            expect(bareQueue.upsertJobScheduler).not.toHaveBeenCalled();
        });

        it('removes a scheduler the queue holds whose id is not declared, and keeps a declared one', async () => {
            queue.getJobSchedulers.mockResolvedValue([
                buildHeldScheduler('alpha'),
                buildHeldScheduler('stale'),
            ]);

            await buildSchedulingQueue(queue, [alpha]).onModuleInit();

            expect(queue.removeJobScheduler).toHaveBeenCalledTimes(1);
            expect(queue.removeJobScheduler).toHaveBeenCalledWith('stale');
        });

        it('removes nothing when every held scheduler is declared', async () => {
            queue.getJobSchedulers.mockResolvedValue([
                buildHeldScheduler('alpha'),
                buildHeldScheduler('beta'),
            ]);

            await buildSchedulingQueue(queue, [alpha, beta]).onModuleInit();

            expect(queue.removeJobScheduler).not.toHaveBeenCalled();
        });

        it('upserts nothing and removes every held scheduler when none is declared', async () => {
            queue.getJobSchedulers.mockResolvedValue([
                buildHeldScheduler('alpha'),
                buildHeldScheduler('stale'),
            ]);

            await subject.onModuleInit();

            expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
            expect(queue.removeJobScheduler).toHaveBeenCalledTimes(2);
            expect(queue.removeJobScheduler).toHaveBeenCalledWith('alpha');
            expect(queue.removeJobScheduler).toHaveBeenCalledWith('stale');
        });

        it('logs one line per removed key, and none when nothing is removed', async () => {
            const log = vi.spyOn(Logger.prototype, 'log');
            queue.getJobSchedulers.mockResolvedValue([
                buildHeldScheduler('alpha'),
                buildHeldScheduler('stale'),
            ]);

            await buildSchedulingQueue(queue, [alpha]).onModuleInit();

            expect(log).toHaveBeenCalledTimes(1);
            expect(log).toHaveBeenCalledWith(
                { queue: 'test-queue', scheduler: 'stale' },
                'Stale job scheduler removed'
            );

            log.mockClear();
            queue.getJobSchedulers.mockResolvedValue([
                buildHeldScheduler('alpha'),
            ]);

            await buildSchedulingQueue(queue, [alpha]).onModuleInit();

            expect(log).not.toHaveBeenCalled();
        });

        it('rejects with the upsert error before getJobSchedulers and removeJobScheduler', async () => {
            const error = new Error('Connection is closed.');
            queue.upsertJobScheduler.mockRejectedValue(error);

            await expect(
                buildSchedulingQueue(queue, [alpha]).onModuleInit()
            ).rejects.toBe(error);
            expect(queue.getJobSchedulers).not.toHaveBeenCalled();
            expect(queue.removeJobScheduler).not.toHaveBeenCalled();
        });
    });

    describe('enqueue', () => {
        it('sends one addBulk whose jobs carry each row name, outboxId, idempotency key as jobId, and priority', async () => {
            queue.addBulk.mockResolvedValue([]);

            await subject.enqueue([
                buildOutboxRow('outbox-1', EnumQueuePriority.high),
                buildOutboxRow('outbox-2', EnumQueuePriority.low),
            ]);

            expect(queue.addBulk).toHaveBeenCalledTimes(1);
            expect(queue.addBulk).toHaveBeenCalledWith([
                {
                    name: 'job-outbox-1',
                    data: { outboxId: 'outbox-1' },
                    opts: {
                        jobId: 'key-outbox-1',
                        priority: EnumQueuePriority.high,
                    },
                },
                {
                    name: 'job-outbox-2',
                    data: { outboxId: 'outbox-2' },
                    opts: {
                        jobId: 'key-outbox-2',
                        priority: EnumQueuePriority.low,
                    },
                },
            ]);
        });

        it('rejects when addBulk rejects', async () => {
            const error = new Error('Connection is closed.');
            queue.addBulk.mockRejectedValue(error);

            await expect(
                subject.enqueue([
                    buildOutboxRow('outbox-1', EnumQueuePriority.high),
                ])
            ).rejects.toBe(error);
        });
    });

    describe('getJobState', () => {
        it('returns null when the job does not exist', async () => {
            queue.getJob.mockResolvedValue(undefined);

            const result = await subject.getJobState('key-outbox-1');

            expect(result).toBeNull();
            expect(queue.getJob).toHaveBeenCalledWith('key-outbox-1');
        });

        it('returns the state, attempts, and failed reason of the job', async () => {
            const job: MockProxy<Job> = mock<Job>({
                attemptsMade: 3,
                failedReason: 'S3 delete failed',
            });
            job.getState.mockResolvedValue(EnumQueueJobState.failed);
            queue.getJob.mockResolvedValue(job);

            const result = await subject.getJobState('key-outbox-1');

            expect(result).toEqual({
                state: EnumQueueJobState.failed,
                attemptsMade: 3,
                failedReason: 'S3 delete failed',
            });
        });

        it('returns a null failed reason when the job has none', async () => {
            const job: MockProxy<Job> = mock<Job>({
                attemptsMade: 1,
                failedReason: undefined as never,
            });
            job.getState.mockResolvedValue(EnumQueueJobState.completed);
            queue.getJob.mockResolvedValue(job);

            const result = await subject.getJobState('key-outbox-1');

            expect(result).toEqual({
                state: EnumQueueJobState.completed,
                attemptsMade: 1,
                failedReason: null,
            });
        });
    });
});
