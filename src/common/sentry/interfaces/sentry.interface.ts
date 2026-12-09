import type { NodeOptions } from '@sentry/nestjs';

export type ISentryStreamedSpan = Parameters<
    NonNullable<NodeOptions['beforeSendSpan']>
>[0];
