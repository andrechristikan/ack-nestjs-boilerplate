import { EnumQueueJobState } from '@common/queue/enums/queue.enum';

/** @public */
export const QueuePendingRunStates: ReadonlySet<string> = new Set<string>([
    EnumQueueJobState.delayed,
    EnumQueueJobState.waiting,
    EnumQueueJobState.prioritized,
    EnumQueueJobState.active,
]);
