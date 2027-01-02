import { registerAs } from '@nestjs/config';
import ms from 'ms';

export interface IConfigStorage {
    publicBaseUrl: string;
    endpoint: string | null;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicBucket: string;
    privateBucket: string;
    requestTimeoutInMs: number;
    maxAttempts: number;
    probeTimeoutInMs: number;
    temporaryPath: string;
}

export default registerAs('storage', (): IConfigStorage => ({
    publicBaseUrl: process.env.STORAGE_PUBLIC_BASE_URL!,
    endpoint:
        process.env.STORAGE_ENDPOINT === ''
            ? null
            : (process.env.STORAGE_ENDPOINT ?? null),
    region: process.env.STORAGE_REGION!,
    accessKeyId: process.env.STORAGE_ACCESS_KEY_ID!,
    secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY!,
    publicBucket: process.env.STORAGE_PUBLIC_BUCKET!,
    privateBucket: process.env.STORAGE_PRIVATE_BUCKET!,
    requestTimeoutInMs: ms('30s'),
    maxAttempts: 3,
    probeTimeoutInMs: ms('3s'),
    temporaryPath: 'temporary',
}));
