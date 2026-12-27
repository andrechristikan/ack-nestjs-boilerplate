import { registerAs } from '@nestjs/config';
import bytes from 'bytes';
import ms from 'ms';

export interface IConfigTermPolicy {
    uploadContentPathPattern: string;
    content: {
        maxSizeInBytes: number;
        signedUploadExpiresInMs: number;
        signedDownloadExpiresInMs: number;
    };
    idempotencyKey: {
        publishPattern: string;
        resendPublishPattern: string;
    };
    queue: {
        maxAttempts: number;
        keepLogs: number;
        removeOnCompleteAgeInSeconds: number;
        removeOnFailAgeInSeconds: number;
        backoffDelayInMs: number;
    };
}

export default registerAs('termPolicy', (): IConfigTermPolicy => ({
    uploadContentPathPattern: 'term-policies/{type}/v{version}',
    content: {
        maxSizeInBytes: bytes('10mb') ?? 0,
        signedUploadExpiresInMs: ms('2m'),
        signedDownloadExpiresInMs: ms('5m'),
    },
    idempotencyKey: {
        publishPattern: '{process}-{termPolicyId}',
        resendPublishPattern: '{process}-{termPolicyId}-{resendNonce}',
    },
    queue: {
        maxAttempts: 3,
        keepLogs: 20,
        removeOnCompleteAgeInSeconds: ms('7d') / 1000,
        removeOnFailAgeInSeconds: ms('14d') / 1000,
        backoffDelayInMs: ms('10s'),
    },
}));
