import { AppEnvSchema } from '@app/dtos/app.env.dto';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { EnumRequestTimezone } from '@common/request/enums/request.enum';
import AppConfig from '@configs/app.config';
import AuthConfig from '@configs/auth.config';
import AwsConfig from '@configs/aws.config';
import LoggerConfig from '@configs/logger.config';
import MessageConfig from '@configs/message.config';
import SentryConfig from '@configs/sentry.config';
import StorageConfig from '@configs/storage.config';
import TermPolicyConfig from '@configs/term-policy.config';
import UserConfig from '@configs/user.config';
import WorkspaceConfig from '@configs/workspace.config';
import {
    expectEnvKeyAtPath,
    sortedRowKeys,
} from '@test/unit/helpers/test.unit.app-env.helper';

interface IEnvKeyRow {
    key: string;
    alternateValue: string;
    derivedPaths: string[];
}

const AppRows: IEnvKeyRow[] = [
    {
        key: 'APP_NAME',
        alternateValue: 'other-app',
        derivedPaths: ['doc.name', 'mfa.passkey.rpName'],
    },
    { key: 'APP_ENV', alternateValue: 'staging', derivedPaths: [] },
    {
        key: 'APP_ENCRYPTION_SECRET',
        alternateValue: `${'c'.repeat(32)}${'D'.repeat(30)}-_`,
        derivedPaths: [],
    },
    { key: 'APP_HTTP_HOST', alternateValue: '127.0.0.1', derivedPaths: [] },
    { key: 'APP_HTTP_PORT', alternateValue: '3001', derivedPaths: [] },
    {
        key: 'APP_HTTP_TRUSTED_PROXIES',
        alternateValue: 'loopback,uniquelocal',
        derivedPaths: [],
    },
];

const FrontendRows: IEnvKeyRow[] = [
    {
        key: 'FRONTEND_BASE_URL',
        alternateValue: 'https://other.example.com',
        derivedPaths: [],
    },
    { key: 'FRONTEND_NAME', alternateValue: 'other-front', derivedPaths: [] },
];

const LoggerRows: IEnvKeyRow[] = [
    { key: 'LOGGER_ENABLED', alternateValue: 'false', derivedPaths: [] },
    { key: 'LOGGER_LEVEL', alternateValue: 'error', derivedPaths: [] },
    { key: 'LOGGER_FILE_ENABLED', alternateValue: 'false', derivedPaths: [] },
    { key: 'LOGGER_PRETTY_ENABLED', alternateValue: 'false', derivedPaths: [] },
    {
        key: 'LOGGER_ACCESS_LOG_ENABLED',
        alternateValue: 'false',
        derivedPaths: [],
    },
];

const SentryRows: IEnvKeyRow[] = [
    {
        key: 'SENTRY_DSN',
        alternateValue: 'https://other@sentry.example.com/2',
        derivedPaths: [],
    },
    {
        key: 'SENTRY_TRACES_SAMPLE_RATE',
        alternateValue: '0.5',
        derivedPaths: [],
    },
    {
        key: 'SENTRY_PROFILE_SESSION_SAMPLE_RATE',
        alternateValue: '0.5',
        derivedPaths: [],
    },
];

const DatabaseRows: IEnvKeyRow[] = [
    {
        key: 'DATABASE_URL',
        alternateValue: 'mongodb://localhost:27017/other',
        derivedPaths: [],
    },
    {
        key: 'DATABASE_DEBUG_ENABLED',
        alternateValue: 'false',
        derivedPaths: [],
    },
];

const RedisRows: IEnvKeyRow[] = [
    {
        key: 'REDIS_CACHE_URL',
        alternateValue: 'redis://localhost:6379/5',
        derivedPaths: [],
    },
    {
        key: 'REDIS_QUEUE_URL',
        alternateValue: 'redis://localhost:6379/6',
        derivedPaths: [],
    },
];

const RequestRows: IEnvKeyRow[] = [
    {
        key: 'REQUEST_CORS_ALLOWED_ORIGINS',
        alternateValue: 'https://a.example.com,https://b.example.com',
        derivedPaths: [],
    },
];

const AuthRows: IEnvKeyRow[] = [
    {
        key: 'AUTH_JWT_AUDIENCE',
        alternateValue: 'https://other.example.com',
        derivedPaths: [],
    },
    { key: 'AUTH_JWT_ISSUER', alternateValue: 'other', derivedPaths: [] },
    {
        key: 'AUTH_JWT_ACCESS_TOKEN_JWKS_URI',
        alternateValue: 'http://localhost:3012/.well-known',
        derivedPaths: [],
    },
    {
        key: 'AUTH_JWT_ACCESS_TOKEN_KID',
        alternateValue: 'other-access-kid',
        derivedPaths: [],
    },
    {
        key: 'AUTH_JWT_ACCESS_TOKEN_PRIVATE_KEY',
        alternateValue: 'other-access-private-key',
        derivedPaths: [],
    },
    {
        key: 'AUTH_JWT_REFRESH_TOKEN_JWKS_URI',
        alternateValue: 'http://localhost:3012/.well-known',
        derivedPaths: [],
    },
    {
        key: 'AUTH_JWT_REFRESH_TOKEN_KID',
        alternateValue: 'other-refresh-kid',
        derivedPaths: [],
    },
    {
        key: 'AUTH_JWT_REFRESH_TOKEN_PRIVATE_KEY',
        alternateValue: 'other-refresh-private-key',
        derivedPaths: [],
    },
    {
        key: 'AUTH_SOCIAL_GOOGLE_CLIENT_ID',
        alternateValue: 'other-google',
        derivedPaths: [],
    },
    {
        key: 'AUTH_SOCIAL_GOOGLE_CLIENT_SECRET',
        alternateValue: 'other-google-secret',
        derivedPaths: [],
    },
    {
        key: 'AUTH_SOCIAL_GITHUB_CLIENT_ID',
        alternateValue: 'other-github',
        derivedPaths: [],
    },
    {
        key: 'AUTH_SOCIAL_GITHUB_CLIENT_SECRET',
        alternateValue: 'other-github-secret',
        derivedPaths: [],
    },
];

const MfaRows: IEnvKeyRow[] = [
    { key: 'MFA_TOTP_ISSUER', alternateValue: 'other', derivedPaths: [] },
    {
        key: 'MFA_TOTP_ENCRYPTION_SECRET',
        alternateValue: `${'c'.repeat(32)}${'D'.repeat(30)}-_`,
        derivedPaths: [],
    },
    {
        key: 'MFA_PASSKEY_RP_ID',
        alternateValue: 'example.com',
        derivedPaths: [],
    },
    {
        key: 'MFA_PASSKEY_ORIGINS',
        alternateValue: 'http://localhost:3000,http://localhost:3001',
        derivedPaths: [],
    },
];

const EmailRows: IEnvKeyRow[] = [
    {
        key: 'EMAIL_NO_REPLY_ADDRESS',
        alternateValue: 'other-noreply@example.com',
        derivedPaths: [],
    },
    {
        key: 'EMAIL_SUPPORT_ADDRESS',
        alternateValue: 'other-support@example.com',
        derivedPaths: [],
    },
];

const AwsRows: IEnvKeyRow[] = [
    {
        key: 'AWS_SES_ACCESS_KEY_ID',
        alternateValue: 'other-ses-key',
        derivedPaths: [],
    },
    {
        key: 'AWS_SES_SECRET_ACCESS_KEY',
        alternateValue: 'other-ses-secret',
        derivedPaths: [],
    },
    {
        key: 'AWS_SES_IDENTITY_ARN',
        alternateValue: 'arn:aws:ses:us-east-1:123456789012:identity/other.com',
        derivedPaths: [],
    },
    { key: 'AWS_SES_REGION', alternateValue: 'eu-west-1', derivedPaths: [] },
    {
        key: 'AWS_SES_ENDPOINT',
        alternateValue: 'http://localhost:4567',
        derivedPaths: [],
    },
];

const StorageRows: IEnvKeyRow[] = [
    {
        key: 'STORAGE_PUBLIC_BASE_URL',
        alternateValue: 'https://files.example.com',
        derivedPaths: [],
    },
    { key: 'STORAGE_ENDPOINT', alternateValue: '', derivedPaths: [] },
    { key: 'STORAGE_REGION', alternateValue: 'eu-west-1', derivedPaths: [] },
    {
        key: 'STORAGE_ACCESS_KEY_ID',
        alternateValue: 'other-key',
        derivedPaths: [],
    },
    {
        key: 'STORAGE_SECRET_ACCESS_KEY',
        alternateValue: 'other-secret',
        derivedPaths: [],
    },
    {
        key: 'STORAGE_PUBLIC_BUCKET',
        alternateValue: 'other-public',
        derivedPaths: [],
    },
    {
        key: 'STORAGE_PRIVATE_BUCKET',
        alternateValue: 'other-private',
        derivedPaths: [],
    },
];

const FirebaseRows: IEnvKeyRow[] = [
    {
        key: 'FIREBASE_PROJECT_ID',
        alternateValue: 'other-firebase-project',
        derivedPaths: [],
    },
    {
        key: 'FIREBASE_CLIENT_EMAIL_ADDRESS',
        alternateValue: 'other-firebase@example.com',
        derivedPaths: [],
    },
    {
        key: 'FIREBASE_PRIVATE_KEY',
        alternateValue: 'other-firebase-private-key',
        derivedPaths: [],
    },
];

describe('config factories', () => {
    describe('app', () => {
        it('holds the timezone and URL versioning as config values', () => {
            const config = AppConfig();

            expect(config.timezone).toBe(EnumRequestTimezone.asiaJakarta);
            expect(config.urlVersioning).toEqual({
                enabled: true,
                prefix: 'v',
                defaultVersion: '1',
            });
        });
    });

    describe('auth', () => {
        it('reads the GitHub keys, null when blank, and bounds a provider call at 10 seconds', () => {
            vi.stubEnv('AUTH_SOCIAL_GITHUB_CLIENT_ID', 'github-id');
            vi.stubEnv('AUTH_SOCIAL_GITHUB_CLIENT_SECRET', 'github-secret');
            const config = AuthConfig();
            vi.stubEnv('AUTH_SOCIAL_GITHUB_CLIENT_ID', '');
            vi.stubEnv('AUTH_SOCIAL_GITHUB_CLIENT_SECRET', '');
            const blankConfig = AuthConfig();
            vi.unstubAllEnvs();

            expect(config.social.github).toEqual({
                clientId: 'github-id',
                clientSecret: 'github-secret',
            });
            expect(blankConfig.social.github).toEqual({
                clientId: null,
                clientSecret: null,
            });
            expect(config.social.timeoutInMs).toBe(10000);
        });

        it('reads the Google keys, null when blank', () => {
            vi.stubEnv('AUTH_SOCIAL_GOOGLE_CLIENT_ID', 'google-id');
            vi.stubEnv('AUTH_SOCIAL_GOOGLE_CLIENT_SECRET', 'google-secret');
            const config = AuthConfig();
            vi.stubEnv('AUTH_SOCIAL_GOOGLE_CLIENT_ID', '');
            vi.stubEnv('AUTH_SOCIAL_GOOGLE_CLIENT_SECRET', '');
            const blankConfig = AuthConfig();
            vi.unstubAllEnvs();

            expect(config.social.google).toEqual({
                clientId: 'google-id',
                clientSecret: 'google-secret',
            });
            expect(blankConfig.social.google).toEqual({
                clientId: null,
                clientSecret: null,
            });
        });

        it('bounds a JWKS fetch at 10 seconds', () => {
            const config = AuthConfig();

            expect(config.jwks.timeoutInMs).toBe(10000);
        });

        it('holds both token lifetimes as config values', () => {
            vi.stubEnv('AUTH_JWT_ACCESS_TOKEN_KID', 'kid');
            const config = AuthConfig();
            vi.unstubAllEnvs();

            expect(config.jwt.accessToken.expiresInSeconds).toBe(3600);
            expect(config.jwt.refreshToken.expiresInSeconds).toBe(2592000);
        });

        it('holds no public key under either token', () => {
            const config = AuthConfig();

            expect(config.jwt.accessToken).not.toHaveProperty('publicKey');
            expect(config.jwt.refreshToken).not.toHaveProperty('publicKey');
        });
    });

    describe('aws', () => {
        it('holds the SES client bounds as config literals', () => {
            const config = AwsConfig();

            expect(config.ses.maxAttempts).toBe(1);
            expect(config.ses.timeoutInMs).toBe(30000);
        });

        it('holds the SES template pacing as a config literal', () => {
            const config = AwsConfig();

            expect(config.ses.templateIntervalInMs).toBe(1000);
        });
    });

    describe('logger', () => {
        it('holds the redaction limits as config values', () => {
            const config = LoggerConfig();

            expect(config.redactMaxDepth).toBe(5);
            expect(config.redactMaxArrayLength).toBe(10);
        });
    });

    describe('message', () => {
        it('holds the default language as a config value', () => {
            const config = MessageConfig();

            expect(config.defaultLanguage).toBe(EnumMessageLanguage.en);
            expect(config.availableLanguages).toEqual(
                Object.values(EnumMessageLanguage)
            );
        });
    });

    describe('sentry', () => {
        it('holds the three SDK limits as config values', () => {
            vi.stubEnv('SENTRY_TRACES_SAMPLE_RATE', '0.3');
            vi.stubEnv('SENTRY_PROFILE_SESSION_SAMPLE_RATE', '0.3');
            const config = SentryConfig();
            vi.unstubAllEnvs();

            expect(config.maxBreadcrumbs).toBe(30);
            expect(config.normalizeDepth).toBe(3);
            expect(config.maxValueLength).toBe(1000);
        });
    });

    describe('storage', () => {
        it('reads the provider-neutral keys at their own paths', () => {
            vi.stubEnv('STORAGE_ENDPOINT', 'http://localhost:4566');
            vi.stubEnv('STORAGE_REGION', 'auto');
            vi.stubEnv('STORAGE_ACCESS_KEY_ID', 'storage-key');
            vi.stubEnv('STORAGE_SECRET_ACCESS_KEY', 'storage-secret');
            vi.stubEnv('STORAGE_PUBLIC_BUCKET', 'storage-public');
            vi.stubEnv('STORAGE_PRIVATE_BUCKET', 'storage-private');
            const config = StorageConfig();
            vi.unstubAllEnvs();

            expect(config).toMatchObject({
                endpoint: 'http://localhost:4566',
                region: 'auto',
                accessKeyId: 'storage-key',
                secretAccessKey: 'storage-secret',
                publicBucket: 'storage-public',
                privateBucket: 'storage-private',
                requestTimeoutInMs: 30000,
                maxAttempts: 3,
            });
        });

        it('reads a blank endpoint as null', () => {
            vi.stubEnv('STORAGE_ENDPOINT', '');
            const config = StorageConfig();
            vi.unstubAllEnvs();

            expect(config.endpoint).toBeNull();
        });

        it('holds exactly the eleven declared keys, with no s3 group and no lifetime', () => {
            const config = StorageConfig();

            expect(Object.keys(config).sort()).toEqual([
                'accessKeyId',
                'endpoint',
                'maxAttempts',
                'privateBucket',
                'probeTimeoutInMs',
                'publicBaseUrl',
                'publicBucket',
                'region',
                'requestTimeoutInMs',
                'secretAccessKey',
                'temporaryPath',
            ]);
        });
    });

    describe('user', () => {
        it('holds each flow its own key pattern, size cap, and link lifetime at a flat path', () => {
            const config = UserConfig();

            expect(config).toMatchObject({
                photoScopePrefixPattern: 'users/{userId}/profile/',
                photoMaxSizeInBytes: 2097152,
                photoSignedUploadExpiresInMs: 120000,
                importScopePrefixPattern:
                    '{temporaryPath}/imports/users/{userId}/',
                importMaxSizeInBytes: 10485760,
                importSignedUploadExpiresInMs: 120000,
                export: {
                    pathPattern: '{temporaryPath}/exports/users/{outboxId}.csv',
                    signedDownloadExpiresInMs: 86400000,
                    filename: 'users.csv',
                },
            });
        });

        it('holds no photo or import group', () => {
            const config = UserConfig();

            expect(config).not.toHaveProperty('photo');
            expect(config).not.toHaveProperty('import');
        });
    });

    describe('termPolicy', () => {
        it('holds the content path pattern, size cap, and both link lifetimes', () => {
            const config = TermPolicyConfig();

            expect(config).toMatchObject({
                uploadContentPathPattern: 'term-policies/{type}/v{version}',
                content: {
                    maxSizeInBytes: 10485760,
                    signedUploadExpiresInMs: 120000,
                    signedDownloadExpiresInMs: 300000,
                },
            });
        });
    });

    describe('workspace', () => {
        it('holds the invite and join-request nonce patterns as config values', () => {
            const config = WorkspaceConfig();

            expect(config.invite.noncePattern).toBe('{workspaceId}:{email}');
            expect(config.joinRequest.noncePattern).toBe(
                '{workspaceId}:{userId}'
            );
        });
    });

    describe('every environment key', () => {
        const Rows: IEnvKeyRow[] = [
            ...AppRows,
            ...FrontendRows,
            ...LoggerRows,
            ...SentryRows,
            ...DatabaseRows,
            ...RedisRows,
            ...RequestRows,
            ...AuthRows,
            ...MfaRows,
            ...EmailRows,
            ...AwsRows,
            ...StorageRows,
            ...FirebaseRows,
        ];

        it('has one row for each key of AppEnvSchema and no other', () => {
            expect(sortedRowKeys(Rows)).toEqual(
                Object.keys(AppEnvSchema.shape).sort()
            );
        });

        it.each(Rows)('puts $key at its own config path', row => {
            expectEnvKeyAtPath(row.key, row.alternateValue, row.derivedPaths);
        });
    });
});
