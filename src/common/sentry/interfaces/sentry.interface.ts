import type { NodeOptions } from '@sentry/nestjs';

export type ISentryIntegration = Extract<
    NonNullable<NodeOptions['integrations']>,
    unknown[]
>[number];

export type ISentryStreamedSpan = Parameters<
    NonNullable<NodeOptions['beforeSendSpan']>
>[0];
