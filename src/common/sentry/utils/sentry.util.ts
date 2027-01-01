import {
    SentryQueueAttemptIntegrationName,
    SentryQueueMechanismType,
    SentryRequestTargetRegex,
} from '@common/sentry/constants/sentry.constant';
import type {
    ISentryIntegration,
    ISentryStreamedSpan,
} from '@common/sentry/interfaces/sentry.interface';
import type { Breadcrumb, Event, Log, RequestEventData } from '@sentry/nestjs';
import {
    LoggerRedactedValue,
    LoggerSensitiveFields,
    LoggerSentryBodyKeys,
    LoggerSentryClientIpFields,
    LoggerSentryFragmentKeys,
    LoggerSentryHeaderKeyPrefixes,
    LoggerSentryQueryKeys,
    LoggerSentryRedactMaxDepth,
    LoggerSentryUrlKeys,
    LoggerUrlEncodedPairRegex,
} from '@common/logger/constants/logger.constant';
import type { LoggerUrlUtil } from '@common/logger/utils/logger.url.util';

export class SentryUtil {
    private readonly sensitiveFields = new Set(
        [...LoggerSensitiveFields, ...LoggerSentryClientIpFields].map(field =>
            field.toLowerCase()
        )
    );

    constructor(private readonly loggerUrlUtil: LoggerUrlUtil) {}

    private readTemplate(name: string | null): string | null {
        if (name === null) {
            return null;
        }

        const separator = name.indexOf(' ');
        if (separator === -1) {
            return null;
        }

        const target = name.slice(separator + 1);

        return SentryRequestTargetRegex.test(target) ? target : null;
    }

    private maskName(name: string): string {
        const target = this.readTemplate(name);
        if (target === null) {
            return name;
        }

        const redactedTarget = this.loggerUrlUtil.redactUrl(target, null);

        return `${name.slice(0, name.indexOf(' '))} ${redactedTarget}`;
    }

    private redactQueryPairs(pairs: [string, string][]): [string, string][] {
        return pairs.map(([key, value]) => {
            const isSensitive = this.loggerUrlUtil.isSensitiveFormKey(key);

            return [key, isSensitive ? LoggerRedactedValue : value];
        });
    }

    private isSensitiveKey(key: string): boolean {
        return this.sensitiveFields.has(key.toLowerCase());
    }

    private isSensitiveHeaderAttribute(key: string): boolean {
        const prefix = LoggerSentryHeaderKeyPrefixes.find(item =>
            key.startsWith(item)
        );
        if (!prefix) {
            return false;
        }

        const header = key.slice(prefix.length).split('.')[0]!;

        const name = header.replaceAll('_', '-');

        return this.isSensitiveKey(name);
    }

    private redactRecord(
        record: object,
        depth: number
    ): Record<string, unknown> {
        const entries: [string, unknown][] = [];
        for (const [key, item] of Object.entries(record)) {
            const isSensitive = this.isSensitiveKey(key);
            if (isSensitive) {
                entries.push([key, LoggerRedactedValue]);
                continue;
            }

            const value = this.redactValue(item, depth + 1);
            entries.push([key, value]);
        }

        return Object.fromEntries(entries);
    }

    private redactValue(value: unknown, depth: number): unknown {
        if (!value || typeof value !== 'object') {
            return value;
        }

        if (depth >= LoggerSentryRedactMaxDepth) {
            return LoggerRedactedValue;
        }

        if (Array.isArray(value)) {
            return value.map(item => this.redactValue(item, depth + 1));
        }

        return this.redactRecord(value, depth);
    }

    private redactFormBody(body: string): string {
        const pairs: string[] = [];
        for (const [key, value] of new URLSearchParams(body)) {
            const isSensitive = this.loggerUrlUtil.isSensitiveFormKey(key);
            const encodedValue = isSensitive
                ? LoggerRedactedValue
                : encodeURIComponent(value);
            pairs.push(`${encodeURIComponent(key)}=${encodedValue}`);
        }

        return pairs.join('&');
    }

    private redactBody(data: unknown): unknown {
        if (typeof data !== 'string') {
            return this.redactValue(data, 0);
        }

        const body = data.trim();
        if (!body) {
            return data;
        }

        if (body.startsWith('{') || body.startsWith('[')) {
            try {
                const redacted = this.redactValue(JSON.parse(body), 0);

                return JSON.stringify(redacted);
            } catch {
                return LoggerRedactedValue;
            }
        }

        const isFormBody = body
            .split('&')
            .every(pair => LoggerUrlEncodedPairRegex.test(pair));
        if (isFormBody) {
            return this.redactFormBody(body);
        }

        return LoggerRedactedValue;
    }

    private scrubData(data: Record<string, unknown> | null): void {
        if (!data) {
            return;
        }

        const route = data['http.route'];
        const template = typeof route === 'string' ? route : null;
        for (const key of LoggerSentryUrlKeys) {
            const value = data[key];
            if (typeof value === 'string') {
                data[key] = this.loggerUrlUtil.redactUrl(value, template);
            }
        }

        for (const key of LoggerSentryQueryKeys) {
            const value = data[key];
            if (typeof value === 'string') {
                data[key] = this.loggerUrlUtil.redactQuery(value);
            }
        }

        for (const key of LoggerSentryFragmentKeys) {
            delete data[key];
        }

        for (const key of LoggerSentryBodyKeys) {
            if (data[key] !== undefined) {
                data[key] = this.redactBody(data[key]);
            }
        }

        for (const key of Object.keys(data)) {
            const isSensitive = this.isSensitiveHeaderAttribute(key);
            if (isSensitive) {
                data[key] = LoggerRedactedValue;
            }
        }
    }

    private scrubRequest(
        request: RequestEventData | null,
        template: string | null
    ): void {
        if (!request) {
            return;
        }

        if (request.url) {
            request.url = this.loggerUrlUtil.redactUrl(request.url, template);
        }

        const query = request.query_string;
        if (typeof query === 'string') {
            request.query_string = this.loggerUrlUtil.redactQuery(query);
        } else if (Array.isArray(query)) {
            request.query_string = this.redactQueryPairs(query);
        } else if (query) {
            const pairs = this.redactQueryPairs(Object.entries(query));
            request.query_string = Object.fromEntries(pairs);
        }

        const headers = request.headers ?? {};
        for (const key of Object.keys(headers)) {
            const isSensitive = this.isSensitiveKey(key);
            if (isSensitive) {
                headers[key] = LoggerRedactedValue;
            }
        }

        const cookies = request.cookies ?? {};
        for (const key of Object.keys(cookies)) {
            cookies[key] = LoggerRedactedValue;
        }

        if (request.data !== undefined) {
            request.data = this.redactBody(request.data);
        }
    }

    /** The integration stays ahead of `Dedupe`: behind it, the dropped capture is remembered and the job's own report is dropped as its repeat. */
    prependQueueAttempt(defaults: ISentryIntegration[]): ISentryIntegration[] {
        return [
            {
                name: SentryQueueAttemptIntegrationName,
                processEvent: (event, hint) =>
                    hint.mechanism?.type === SentryQueueMechanismType
                        ? null
                        : event,
            },
            ...defaults,
        ];
    }

    scrubEvent<T extends Event>(event: T): T {
        const template = this.readTemplate(event.transaction ?? null);
        this.scrubRequest(event.request ?? null, template);
        if (event.transaction) {
            event.transaction = this.maskName(event.transaction);
        }
        this.scrubData(event.contexts?.trace?.data ?? null);

        for (const breadcrumb of event.breadcrumbs ?? []) {
            this.scrubData(breadcrumb.data ?? null);
        }

        if (event.extra) {
            event.extra = this.redactRecord(event.extra, 0);
        }

        if (event.contexts) {
            for (const [name, context] of Object.entries(event.contexts)) {
                if (context) {
                    event.contexts[name] = this.redactRecord(context, 0);
                }
            }
        }

        return event;
    }

    scrubSpan(span: ISentryStreamedSpan): ISentryStreamedSpan {
        span.name = this.maskName(span.name);
        this.scrubData(span.attributes);

        return span;
    }

    scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
        this.scrubData(breadcrumb.data ?? null);

        return breadcrumb;
    }

    scrubLog(log: Log): Log {
        if (!log.attributes) {
            return log;
        }

        const attributes = this.redactRecord(log.attributes, 0);
        this.scrubData(attributes);
        log.attributes = attributes;

        return log;
    }
}
