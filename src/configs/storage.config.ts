import { registerAs } from '@nestjs/config';
import ms from 'ms';

export interface IConfigStorage {
    publicBaseUrl: string;
    s3: {
        endpoint: string | null;
        region: string;
        accessKeyId: string;
        secretAccessKey: string;
        forcePathStyle: boolean;
        publicBucket: string;
        privateBucket: string;
        requestTimeoutInMs: number;
        maxAttempts: number;
    };
    signedUpload: {
        expiresInMs: number;
    };
    signedDownload: {
        expiresInMs: number;
    };
    probeTimeoutInMs: number;
}

export default registerAs('storage', (): IConfigStorage => ({
    publicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL!,
    s3: {
        endpoint:
            process.env.STORAGE_S3_ENDPOINT === ''
                ? null
                : (process.env.STORAGE_S3_ENDPOINT ?? null),
        region: process.env.STORAGE_S3_REGION!,
        accessKeyId: process.env.STORAGE_S3_ACCESS_KEY_ID!,
        secretAccessKey: process.env.STORAGE_S3_SECRET_ACCESS_KEY!,
        forcePathStyle: process.env.STORAGE_S3_FORCE_PATH_STYLE === 'true',
        publicBucket: process.env.STORAGE_S3_PUBLIC_BUCKET!,
        privateBucket: process.env.STORAGE_S3_PRIVATE_BUCKET!,
        requestTimeoutInMs: ms('30s'),
        maxAttempts: 3,
    },
    signedUpload: {
        expiresInMs: ms('2m'),
    },
    signedDownload: {
        expiresInMs: ms('5m'),
    },
    probeTimeoutInMs: ms('3s'),
}));
