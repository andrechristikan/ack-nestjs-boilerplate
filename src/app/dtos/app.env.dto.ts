import { z } from 'zod';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { AwsOptionalEnvSesIdentityArnSchema } from '@common/aws/validations/aws.ses-identity-arn.validation';
import { HelperEncryptionSecretSchema } from '@common/helper/validations/helper.encryption-secret.validation';
import { EnumLoggerLevel } from '@common/logger/enums/logger.enum';
import {
    RequestPasskeyWildcardOriginPrefix,
    RequestWildcard,
} from '@common/request/constants/request.constant';
import { RequestBooleanStringSchema } from '@common/request/validations/request.boolean-string.validation';
import { RequestEmailSchema } from '@common/request/validations/request.email.validation';
import { RequestUrlNoTrailingSlashSchema } from '@common/request/validations/request.url-no-trailing-slash.validation';
import {
    RequestOptionalEnvEmailSchema,
    RequestOptionalEnvStringSchema,
    RequestOptionalEnvTrustedProxySchema,
    RequestOptionalEnvUrlNoTrailingSlashSchema,
    RequestOptionalEnvUrlSchema,
} from '@common/request/validations/request.optional-env.validation';
import { EnumStorageDriver } from '@common/storage/enums/storage.enum';
import { StorageOptionalEnvLocalSigningKeySchema } from '@common/storage/validations/storage.local-signing-key.validation';

/** @public */
export const AppEnvSchema = z
    .object({
        APP_NAME: z.string().min(1),
        APP_ENV: z.enum(EnumAppEnvironment),
        APP_ENCRYPTION_SECRET: HelperEncryptionSecretSchema,

        EMAIL_NO_REPLY_ADDRESS: RequestEmailSchema,
        EMAIL_SUPPORT_ADDRESS: RequestEmailSchema,

        FRONTEND_NAME: z.string().min(1),
        FRONTEND_BASE_URL: RequestUrlNoTrailingSlashSchema,

        APP_HTTP_HOST: z.string().min(1),
        APP_HTTP_PORT: z.coerce.number().int(),
        APP_HTTP_TRUSTED_PROXIES: RequestOptionalEnvTrustedProxySchema,

        LOGGER_ENABLED: RequestBooleanStringSchema,
        LOGGER_LEVEL: z.enum(EnumLoggerLevel),
        LOGGER_FILE_ENABLED: RequestBooleanStringSchema,
        LOGGER_PRETTY_ENABLED: RequestBooleanStringSchema,
        LOGGER_ACCESS_LOG_ENABLED: RequestBooleanStringSchema,

        REQUEST_CORS_ALLOWED_ORIGINS: z.string().min(1),

        DATABASE_URL: z.string().min(1),
        DATABASE_DEBUG_ENABLED: RequestBooleanStringSchema,

        AUTH_JWT_AUDIENCE: z.string().min(1),
        AUTH_JWT_ISSUER: z.string().min(1),
        AUTH_JWT_ACCESS_TOKEN_JWKS_URI: z.url(),
        AUTH_JWT_ACCESS_TOKEN_KID: z.string().min(1),
        AUTH_JWT_ACCESS_TOKEN_PRIVATE_KEY: z.string().min(1),
        AUTH_JWT_REFRESH_TOKEN_JWKS_URI: z.url(),
        AUTH_JWT_REFRESH_TOKEN_KID: z.string().min(1),
        AUTH_JWT_REFRESH_TOKEN_PRIVATE_KEY: z.string().min(1),

        MFA_TOTP_ISSUER: z.string().min(1),
        MFA_TOTP_ENCRYPTION_SECRET: HelperEncryptionSecretSchema,
        MFA_PASSKEY_RP_ID: z.string().min(1),
        MFA_PASSKEY_ORIGINS: z.string().min(1),

        AUTH_SOCIAL_GOOGLE_CLIENT_ID: RequestOptionalEnvStringSchema,
        AUTH_SOCIAL_GOOGLE_CLIENT_SECRET: RequestOptionalEnvStringSchema,
        AUTH_SOCIAL_GITHUB_CLIENT_ID: RequestOptionalEnvStringSchema,
        AUTH_SOCIAL_GITHUB_CLIENT_SECRET: RequestOptionalEnvStringSchema,

        STORAGE_DRIVER: z.enum(EnumStorageDriver),
        STORAGE_PUBLIC_BASE_URL: RequestUrlNoTrailingSlashSchema,
        STORAGE_LOCAL_ROOT_PATH: RequestOptionalEnvStringSchema,
        STORAGE_LOCAL_SIGNING_KEY: StorageOptionalEnvLocalSigningKeySchema,
        STORAGE_S3_ENDPOINT: RequestOptionalEnvUrlNoTrailingSlashSchema,
        STORAGE_S3_REGION: RequestOptionalEnvStringSchema,
        STORAGE_S3_ACCESS_KEY_ID: RequestOptionalEnvStringSchema,
        STORAGE_S3_SECRET_ACCESS_KEY: RequestOptionalEnvStringSchema,
        STORAGE_S3_FORCE_PATH_STYLE: RequestBooleanStringSchema,
        STORAGE_S3_PUBLIC_BUCKET: RequestOptionalEnvStringSchema,
        STORAGE_S3_PRIVATE_BUCKET: RequestOptionalEnvStringSchema,

        AWS_SES_ACCESS_KEY_ID: z.string().min(1),
        AWS_SES_SECRET_ACCESS_KEY: z.string().min(1),
        AWS_SES_IDENTITY_ARN: AwsOptionalEnvSesIdentityArnSchema,
        AWS_SES_REGION: z.string().min(1),
        AWS_SES_ENDPOINT: RequestOptionalEnvUrlNoTrailingSlashSchema,

        REDIS_CACHE_URL: z.string().min(1),
        REDIS_QUEUE_URL: z.string().min(1),

        SENTRY_DSN: RequestOptionalEnvUrlSchema,
        SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1),
        SENTRY_PROFILE_SESSION_SAMPLE_RATE: z.coerce.number().min(0).max(1),

        FIREBASE_PROJECT_ID: RequestOptionalEnvStringSchema,
        FIREBASE_CLIENT_EMAIL_ADDRESS: RequestOptionalEnvEmailSchema,
        FIREBASE_PRIVATE_KEY: RequestOptionalEnvStringSchema,
    })
    .superRefine((env, ctx) => {
        const requireAll = (
            triggered: boolean,
            keys: ReadonlyArray<keyof typeof env>,
            reason: string
        ): void => {
            if (!triggered) {
                return;
            }

            for (const key of keys) {
                if (!env[key]) {
                    ctx.addIssue({
                        code: 'custom',
                        path: [key],
                        message: `${key} is required when ${reason}`,
                    });
                }
            }
        };

        requireAll(
            env.STORAGE_DRIVER === EnumStorageDriver.local,
            ['STORAGE_LOCAL_ROOT_PATH', 'STORAGE_LOCAL_SIGNING_KEY'],
            'STORAGE_DRIVER is local'
        );

        requireAll(
            env.STORAGE_DRIVER === EnumStorageDriver.s3,
            [
                'STORAGE_S3_REGION',
                'STORAGE_S3_ACCESS_KEY_ID',
                'STORAGE_S3_SECRET_ACCESS_KEY',
                'STORAGE_S3_PUBLIC_BUCKET',
                'STORAGE_S3_PRIVATE_BUCKET',
            ],
            'STORAGE_DRIVER is s3'
        );

        requireAll(
            env.FIREBASE_PROJECT_ID !== null ||
                env.FIREBASE_CLIENT_EMAIL_ADDRESS !== null ||
                env.FIREBASE_PRIVATE_KEY !== null,
            [
                'FIREBASE_PROJECT_ID',
                'FIREBASE_CLIENT_EMAIL_ADDRESS',
                'FIREBASE_PRIVATE_KEY',
            ],
            'a Firebase key is set'
        );

        requireAll(
            env.AUTH_SOCIAL_GITHUB_CLIENT_ID !== null ||
                env.AUTH_SOCIAL_GITHUB_CLIENT_SECRET !== null,
            [
                'AUTH_SOCIAL_GITHUB_CLIENT_ID',
                'AUTH_SOCIAL_GITHUB_CLIENT_SECRET',
            ],
            'a GitHub sign-in key is set'
        );

        requireAll(
            env.AUTH_SOCIAL_GOOGLE_CLIENT_ID !== null ||
                env.AUTH_SOCIAL_GOOGLE_CLIENT_SECRET !== null,
            [
                'AUTH_SOCIAL_GOOGLE_CLIENT_ID',
                'AUTH_SOCIAL_GOOGLE_CLIENT_SECRET',
            ],
            'a Google sign-in key is set'
        );

        if (
            env.APP_ENV === EnumAppEnvironment.production &&
            env.REQUEST_CORS_ALLOWED_ORIGINS.split(',').some(
                origin => origin.trim() === RequestWildcard
            )
        ) {
            ctx.addIssue({
                code: 'custom',
                path: ['REQUEST_CORS_ALLOWED_ORIGINS'],
                message: 'Must list origins in production',
            });
        }

        if (
            env.APP_ENV === EnumAppEnvironment.production &&
            env.APP_HTTP_TRUSTED_PROXIES === null
        ) {
            ctx.addIssue({
                code: 'custom',
                path: ['APP_HTTP_TRUSTED_PROXIES'],
                message: 'Must be set in production',
            });
        }

        const passkeyOrigins = env.MFA_PASSKEY_ORIGINS.split(',')
            .map(origin => origin.trim())
            .filter(origin => origin !== '');
        if (passkeyOrigins.length === 0) {
            ctx.addIssue({
                code: 'custom',
                path: ['MFA_PASSKEY_ORIGINS'],
                message: 'Must list at least one origin',
            });
        }
        for (const origin of passkeyOrigins) {
            const androidPrefix = 'android:apk-key-hash:';
            let isAllowed = false;
            if (origin === RequestWildcard) {
                isAllowed = env.APP_ENV !== EnumAppEnvironment.production;
            } else if (origin.startsWith(androidPrefix)) {
                isAllowed = origin.length > androidPrefix.length;
            } else if (origin.startsWith(RequestPasskeyWildcardOriginPrefix)) {
                const domain = origin.slice(
                    RequestPasskeyWildcardOriginPrefix.length
                );
                isAllowed =
                    domain === env.MFA_PASSKEY_RP_ID ||
                    domain.endsWith(`.${env.MFA_PASSKEY_RP_ID}`);
            } else if (
                !origin.includes(RequestWildcard) &&
                URL.canParse(origin)
            ) {
                const url = new URL(origin);
                isAllowed =
                    (url.protocol === 'https:' || url.protocol === 'http:') &&
                    url.origin === origin;
            }

            if (!isAllowed) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['MFA_PASSKEY_ORIGINS'],
                    message: `${origin} must be an exact origin, https://*.<domain> under MFA_PASSKEY_RP_ID, or android:apk-key-hash:<hash>`,
                });
            }
        }

        if (
            env.APP_ENV === EnumAppEnvironment.production &&
            env.DATABASE_DEBUG_ENABLED
        ) {
            ctx.addIssue({
                code: 'custom',
                path: ['DATABASE_DEBUG_ENABLED'],
                message: 'Must be false in production',
            });
        }
    });

/** @public */
export type AppEnvDto = z.infer<typeof AppEnvSchema>;
