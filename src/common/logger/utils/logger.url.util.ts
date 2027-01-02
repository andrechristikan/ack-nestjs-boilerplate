import { Injectable } from '@nestjs/common';
import {
    LoggerFormKeySeparatorRegex,
    LoggerRedactedValue,
    LoggerSensitiveFields,
    LoggerUrlOriginRegex,
    LoggerUrlParamRegex,
} from '@common/logger/constants/logger.constant';
import { RequestWildcard } from '@common/request/constants/request.constant';

@Injectable()
export class LoggerUrlUtil {
    private readonly sensitiveFields = new Set(
        LoggerSensitiveFields.map(field => field.toLowerCase())
    );

    private matchesGlob(path: string, pattern: string): boolean {
        const segments = pattern.split(RequestWildcard);
        const head = segments[0]!;
        const tail = segments[segments.length - 1]!;
        if (
            path.length < head.length + tail.length ||
            !path.startsWith(head) ||
            !path.endsWith(tail)
        ) {
            return false;
        }

        const end = path.length - tail.length;
        let position = head.length;
        for (const segment of segments.slice(1, -1)) {
            const index = path.indexOf(segment, position);
            if (index === -1 || index + segment.length > end) {
                return false;
            }

            position = index + segment.length;
        }

        return true;
    }

    private isSensitive(name: string): boolean {
        return this.sensitiveFields.has(name.toLowerCase());
    }

    private splitSegments(path: string): string[] {
        const segments = path.split('/');
        const hasTrailingSlash =
            segments.length > 2 && segments[segments.length - 1] === '';

        return hasTrailingSlash ? segments.slice(0, -1) : segments;
    }

    private redactPath(path: string, template: string | null): string {
        if (template === null) {
            return path;
        }

        const templateSegments = this.splitSegments(template);
        const segments = this.splitSegments(path);
        if (segments.length !== templateSegments.length) {
            return path;
        }

        const redacted = segments
            .map((segment, index) => {
                const name =
                    LoggerUrlParamRegex.exec(templateSegments[index]!)?.[1] ??
                    null;

                if (name === null) {
                    return segment;
                }

                const isSensitive = this.isSensitive(name);

                return isSensitive ? LoggerRedactedValue : segment;
            })
            .join('/');

        return path.length > 1 && path.endsWith('/')
            ? `${redacted}/`
            : redacted;
    }

    /** Takes a decoded form or query key; true when any segment split at `[`, `]`, or `.` is sensitive, case-insensitively. */
    isSensitiveFormKey(key: string): boolean {
        return key
            .split(LoggerFormKeySeparatorRegex)
            .some(segment => this.isSensitive(segment));
    }

    /** Returns the url up to its first `?` or `#`. */
    extractPath(url: string): string {
        return url.split('#')[0]!.split('?')[0]!;
    }

    /** Keeps every path segment when `template` is null or its segment count differs from the path (one trailing slash ignored on both); redacts a segment whose template param name is sensitive and a sensitive query value; drops the fragment. */
    redactUrl(url: string, template: string | null): string {
        const withoutFragment = url.split('#')[0]!;
        const target = this.extractPath(withoutFragment);
        const queryIndex =
            target.length === withoutFragment.length ? -1 : target.length;
        const origin = LoggerUrlOriginRegex.exec(target)?.[0] ?? '';
        const redactedPath = this.redactPath(
            target.slice(origin.length),
            template
        );
        const path = `${origin}${redactedPath}`;
        if (queryIndex === -1) {
            return path;
        }

        const query = this.redactQuery(withoutFragment.slice(queryIndex + 1));

        return `${path}?${query}`;
    }

    redactQuery(query: string): string {
        return query
            .split('&')
            .map(pair => {
                const separator = pair.indexOf('=');
                if (separator === -1) {
                    return pair;
                }

                const key = pair.slice(0, separator);
                const decodedKey =
                    new URLSearchParams(key).keys().next().value ?? '';
                const isSensitive = this.isSensitiveFormKey(decodedKey);

                return isSensitive ? `${key}=${LoggerRedactedValue}` : pair;
            })
            .join('&');
    }

    matchesPatterns(url: string, patterns: string[]): boolean {
        if (!url || !patterns.length) {
            return false;
        }

        let pathname: string;
        try {
            const urlObj = new URL(url);
            pathname = urlObj.pathname;
        } catch {
            pathname = this.extractPath(url);
        }

        const normalizedPath = pathname.toLowerCase();

        return patterns.some(pattern => {
            if (!pattern) {
                return false;
            }

            const normalizedPattern = pattern.toLowerCase();

            if (normalizedPath === normalizedPattern) {
                return true;
            }

            if (!pattern.includes(RequestWildcard)) {
                return false;
            }

            if (normalizedPattern === RequestWildcard) {
                return true;
            }

            if (normalizedPattern.endsWith(RequestWildcard)) {
                const basePattern = normalizedPattern.slice(0, -1);

                if (basePattern.endsWith('/')) {
                    return normalizedPath.startsWith(basePattern);
                }

                return (
                    normalizedPath === basePattern ||
                    normalizedPath.startsWith(`${basePattern}/`)
                );
            }

            return this.matchesGlob(normalizedPath, normalizedPattern);
        });
    }
}
