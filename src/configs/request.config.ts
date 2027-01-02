import { FileSizeInBytes } from '@common/file/constants/file.constant';
import {
    EnumRequestHeader,
    EnumRequestThrottleName,
    EnumRequestThrottleRoute,
} from '@common/request/enums/request.enum';
import type {
    IRequestThrottlePolicy,
    IRequestThrottleRoutePolicies,
} from '@common/request/interfaces/request.interface';
import { registerAs } from '@nestjs/config';
import bytes from 'bytes';
import ms from 'ms';
import { EnumResponseHeader } from '@common/response/enums/response.enum';

export interface IConfigRequest {
    body: {
        json: { limitInBytes: number };
        text: { limitInBytes: number };
        urlencoded: { limitInBytes: number };
        applicationOctetStream: { limitInBytes: number };
    };
    timeoutInMs: number;
    cors: {
        allowedMethods: string[];
        allowedOrigins: string[];
        allowedHeaders: string[];
        exposedHeaders: string[];
        maxAgeInSeconds: number;
    };
    helmet: {
        maxAgeInSeconds: number;
        includeSubDomainsEnabled: boolean;
        preloadEnabled: boolean;
    };
    throttle: {
        default: IRequestThrottlePolicy;
        user: IRequestThrottlePolicy;
        route: IRequestThrottleRoutePolicies;
        keyPattern: string;
        blockKeyPattern: string;
        sequenceKeyPattern: string;
    };
}

export default registerAs('request', (): IConfigRequest => {
    const throttleHeaderSuffixes = [
        '',
        `-${EnumRequestThrottleName.route}`,
        `-${EnumRequestThrottleName.user}`,
    ];

    return {
        body: {
            json: {
                limitInBytes: bytes('500kb') ?? 512000,
            },
            text: {
                limitInBytes: bytes('1mb') ?? 1048576,
            },
            urlencoded: {
                limitInBytes: bytes('1mb') ?? 1048576,
            },
            applicationOctetStream: {
                limitInBytes: FileSizeInBytes,
            },
        },
        timeoutInMs: ms('30s'),
        cors: {
            allowedMethods: [
                'GET',
                'DELETE',
                'PUT',
                'PATCH',
                'POST',
                'HEAD',
                'OPTIONS',
            ],
            allowedOrigins: process.env
                .REQUEST_CORS_ALLOWED_ORIGINS!.split(',')
                .map(origin => origin.trim())
                .filter(origin => origin !== ''),
            allowedHeaders: [
                EnumRequestHeader.accept,
                EnumRequestHeader.acceptLanguage,
                EnumRequestHeader.contentLanguage,
                EnumRequestHeader.contentType,
                EnumRequestHeader.authorization,
                EnumRequestHeader.requestedWith,
                EnumRequestHeader.userAgent,
                EnumRequestHeader.customLang,
                EnumRequestHeader.apiKey,
                EnumRequestHeader.workspaceId,
                EnumRequestHeader.anonymousId,
                EnumRequestHeader.id,
                EnumRequestHeader.correlationId,
                EnumRequestHeader.sentryTrace,
                EnumRequestHeader.baggage,
            ],
            exposedHeaders: [
                EnumResponseHeader.retryAfter,
                ...throttleHeaderSuffixes.flatMap(suffix =>
                    [
                        EnumResponseHeader.rateLimitLimit,
                        EnumResponseHeader.rateLimitRemaining,
                        EnumResponseHeader.rateLimitReset,
                    ].map(header => `${header}${suffix}`)
                ),
                EnumRequestHeader.customLang,
                EnumResponseHeader.timestamp,
                EnumResponseHeader.timezone,
                EnumResponseHeader.version,
                EnumResponseHeader.repoVersion,
                EnumRequestHeader.id,
                EnumRequestHeader.correlationId,
                EnumResponseHeader.responseTime,
                EnumResponseHeader.contentDisposition,
            ],
            maxAgeInSeconds: ms('1d') / 1000,
        },
        helmet: {
            maxAgeInSeconds: ms('365d') / 1000,
            includeSubDomainsEnabled: true,
            preloadEnabled: false,
        },
        throttle: {
            default: {
                ttlInMs: ms('1m'),
                limit: 300,
                blockDurationInMs: ms('1m'),
            },
            user: {
                ttlInMs: ms('1m'),
                limit: 100,
                blockDurationInMs: ms('1m'),
            },
            route: {
                [EnumRequestThrottleRoute.strict]: {
                    ttlInMs: ms('1m'),
                    limit: 5,
                    blockDurationInMs: ms('5m'),
                },
                [EnumRequestThrottleRoute.moderate]: {
                    ttlInMs: ms('1m'),
                    limit: 20,
                    blockDurationInMs: ms('5m'),
                },
                [EnumRequestThrottleRoute.relaxed]: {
                    ttlInMs: ms('1m'),
                    limit: 60,
                    blockDurationInMs: ms('5m'),
                },
            },
            keyPattern: 'Request:Throttle:{name}:{tracker}',
            blockKeyPattern: 'Request:Throttle:Block:{name}:{tracker}',
            sequenceKeyPattern: 'Request:Throttle:Seq:{name}:{tracker}',
        },
    };
});
