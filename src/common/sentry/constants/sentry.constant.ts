/** @public */
export const SentryRequestTargetRegex = /^(?:\/|https?:\/\/)/;

/**
 * The SDK's own `MECHANISM_BULLMQ` in `@sentry/nestjs`, set on every error it captures from a `@Processor` class; with another value, each failed attempt reaches Sentry untagged.
 *
 * @public
 */
export const SentryQueueMechanismType = 'auto.queue.nestjs.bullmq';

/** @public */
export const SentryQueueAttemptIntegrationName =
    'SentryQueueAttemptIntegrationName';
