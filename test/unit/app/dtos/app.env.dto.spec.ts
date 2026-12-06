import { AppEnvSchema } from '@app/dtos/app.env.dto';
import { EnumAppEnvironment } from '@app/enums/app.enum';
import { EnumLoggerLevel } from '@common/logger/enums/logger.enum';
import {
    buildBlankEnv,
    isEveryEnvPlaceholder,
    omitKey,
    readEnvExample,
    readEnvExampleLines,
} from '@test/unit/helpers/test.unit.app-env.helper';

describe('AppEnvSchema', () => {
    const encryptionSecret = `${'a'.repeat(32)}${'B'.repeat(30)}_-`;

    let validEnv: Record<string, string>;

    beforeEach(() => {
        validEnv = {
            APP_NAME: 'ack',
            APP_ENV: EnumAppEnvironment.local,
            APP_ENCRYPTION_SECRET: encryptionSecret,

            FRONTEND_NAME: 'ack',
            FRONTEND_BASE_URL: 'http://localhost:3000',

            APP_HTTP_HOST: 'localhost',
            APP_HTTP_PORT: '3000',

            LOGGER_ENABLED: 'true',
            LOGGER_LEVEL: EnumLoggerLevel.info,
            LOGGER_FILE_ENABLED: 'false',
            LOGGER_PRETTY_ENABLED: 'false',
            LOGGER_ACCESS_LOG_ENABLED: 'true',

            REQUEST_CORS_ALLOWED_ORIGINS: '*',

            DATABASE_URL: 'mongodb://localhost:27017/ack',
            DATABASE_DEBUG_ENABLED: 'false',

            AUTH_JWT_AUDIENCE: 'https://example.com',
            AUTH_JWT_ISSUER: 'ack',
            AUTH_JWT_ACCESS_TOKEN_JWKS_URI: 'http://localhost:3011/.well-known',
            AUTH_JWT_ACCESS_TOKEN_KID: 'access-kid',
            AUTH_JWT_ACCESS_TOKEN_PRIVATE_KEY: 'access-private-key',
            AUTH_JWT_REFRESH_TOKEN_JWKS_URI:
                'http://localhost:3011/.well-known',
            AUTH_JWT_REFRESH_TOKEN_KID: 'refresh-kid',
            AUTH_JWT_REFRESH_TOKEN_PRIVATE_KEY: 'refresh-private-key',

            MFA_TOTP_ISSUER: 'ack',
            MFA_TOTP_ENCRYPTION_SECRET: encryptionSecret,
            MFA_PASSKEY_RP_ID: 'localhost',
            MFA_PASSKEY_ORIGINS: 'http://localhost:3000',

            EMAIL_NO_REPLY_ADDRESS: 'noreply@example.com',
            EMAIL_SUPPORT_ADDRESS: 'support@example.com',

            AWS_S3_ACCESS_KEY_ID: 's3-key',
            AWS_S3_SECRET_ACCESS_KEY: 's3-secret',
            AWS_S3_REGION: 'ap-southeast-1',
            AWS_S3_PUBLIC_BUCKET: 'public',
            AWS_S3_PUBLIC_ARN: 'arn:aws:s3:::public',
            AWS_S3_PRIVATE_BUCKET: 'private',
            AWS_S3_PRIVATE_ARN: 'arn:aws:s3:::private',

            AWS_SES_ACCESS_KEY_ID: 'ses-key',
            AWS_SES_SECRET_ACCESS_KEY: 'ses-secret',
            AWS_SES_REGION: 'ap-southeast-1',

            REDIS_CACHE_URL: 'redis://localhost:6379/0',
            REDIS_QUEUE_URL: 'redis://localhost:6379/1',

            SENTRY_TRACES_SAMPLE_RATE: '0.3',
            SENTRY_PROFILE_SESSION_SAMPLE_RATE: '0.3',
        };
    });

    describe('required variables', () => {
        it('parses into exactly the declared required fields', () => {
            const result = AppEnvSchema.parse(validEnv);

            expect(result).toEqual({
                APP_NAME: 'ack',
                APP_ENV: EnumAppEnvironment.local,
                APP_ENCRYPTION_SECRET: encryptionSecret,

                FRONTEND_NAME: 'ack',
                FRONTEND_BASE_URL: 'http://localhost:3000',

                APP_HTTP_HOST: 'localhost',
                APP_HTTP_PORT: 3000,

                LOGGER_ENABLED: true,
                LOGGER_LEVEL: EnumLoggerLevel.info,
                LOGGER_FILE_ENABLED: false,
                LOGGER_PRETTY_ENABLED: false,
                LOGGER_ACCESS_LOG_ENABLED: true,

                REQUEST_CORS_ALLOWED_ORIGINS: '*',

                DATABASE_URL: 'mongodb://localhost:27017/ack',
                DATABASE_DEBUG_ENABLED: false,

                AUTH_JWT_AUDIENCE: 'https://example.com',
                AUTH_JWT_ISSUER: 'ack',
                AUTH_JWT_ACCESS_TOKEN_JWKS_URI:
                    'http://localhost:3011/.well-known',
                AUTH_JWT_ACCESS_TOKEN_KID: 'access-kid',
                AUTH_JWT_ACCESS_TOKEN_PRIVATE_KEY: 'access-private-key',
                AUTH_JWT_REFRESH_TOKEN_JWKS_URI:
                    'http://localhost:3011/.well-known',
                AUTH_JWT_REFRESH_TOKEN_KID: 'refresh-kid',
                AUTH_JWT_REFRESH_TOKEN_PRIVATE_KEY: 'refresh-private-key',

                MFA_TOTP_ISSUER: 'ack',
                MFA_TOTP_ENCRYPTION_SECRET: encryptionSecret,
                MFA_PASSKEY_RP_ID: 'localhost',
                MFA_PASSKEY_ORIGINS: 'http://localhost:3000',

                EMAIL_NO_REPLY_ADDRESS: 'noreply@example.com',
                EMAIL_SUPPORT_ADDRESS: 'support@example.com',

                AWS_S3_ACCESS_KEY_ID: 's3-key',
                AWS_S3_SECRET_ACCESS_KEY: 's3-secret',
                AWS_S3_REGION: 'ap-southeast-1',
                AWS_S3_PUBLIC_BUCKET: 'public',
                AWS_S3_PUBLIC_ARN: 'arn:aws:s3:::public',
                AWS_S3_PRIVATE_BUCKET: 'private',
                AWS_S3_PRIVATE_ARN: 'arn:aws:s3:::private',

                AWS_SES_ACCESS_KEY_ID: 'ses-key',
                AWS_SES_SECRET_ACCESS_KEY: 'ses-secret',
                AWS_SES_REGION: 'ap-southeast-1',

                REDIS_CACHE_URL: 'redis://localhost:6379/0',
                REDIS_QUEUE_URL: 'redis://localhost:6379/1',
                SENTRY_TRACES_SAMPLE_RATE: 0.3,
                SENTRY_PROFILE_SESSION_SAMPLE_RATE: 0.3,

                APP_HTTP_TRUSTED_PROXIES: null,
                AUTH_SOCIAL_GOOGLE_CLIENT_ID: null,
                AUTH_SOCIAL_GOOGLE_CLIENT_SECRET: null,
                AUTH_SOCIAL_GITHUB_CLIENT_ID: null,
                AUTH_SOCIAL_GITHUB_CLIENT_SECRET: null,
                AWS_S3_ENDPOINT: null,
                AWS_S3_PUBLIC_CDN_URL: null,
                AWS_S3_PRIVATE_CDN_URL: null,
                AWS_SES_IDENTITY_ARN: null,
                AWS_SES_ENDPOINT: null,
                AWS_SNS_ACCESS_KEY_ID: null,
                AWS_SNS_SECRET_ACCESS_KEY: null,
                AWS_SNS_REGION: null,
                AWS_SNS_ENDPOINT: null,
                AWS_SNS_SENDER_ID: null,
                SENTRY_DSN: null,
                FIREBASE_PROJECT_ID: null,
                FIREBASE_CLIENT_EMAIL_ADDRESS: null,
                FIREBASE_PRIVATE_KEY: null,
            });
        });

        it('coerces the numeric variables to numbers', () => {
            const result = AppEnvSchema.parse(validEnv);

            expect(result.APP_HTTP_PORT).toBe(3000);
        });

        it('coerces the boolean string variables to booleans', () => {
            const result = AppEnvSchema.parse(validEnv);

            expect(result.LOGGER_ENABLED).toBe(true);
            expect(result.LOGGER_FILE_ENABLED).toBe(false);
            expect(result.DATABASE_DEBUG_ENABLED).toBe(false);
        });

        it('leaves the optional variables null when absent', () => {
            const result = AppEnvSchema.parse(validEnv);

            expect(result.AWS_S3_ENDPOINT).toBeNull();
            expect(result.APP_HTTP_TRUSTED_PROXIES).toBeNull();
            expect(result.SENTRY_DSN).toBeNull();
            expect(result.FIREBASE_PROJECT_ID).toBeNull();
        });

        it('strips an undeclared variable', () => {
            const result = AppEnvSchema.parse({
                ...validEnv,
                NOT_DECLARED_HERE: 'value',
            });

            expect(result).not.toHaveProperty('NOT_DECLARED_HERE');
        });
    });

    describe('invalid variables', () => {
        it.each([['true'], ['1'], ['loopbak'], ['10.0.0.0/33']])(
            'rejects APP_HTTP_TRUSTED_PROXIES %s',
            value => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    APP_HTTP_TRUSTED_PROXIES: value,
                });

                expect(result.error?.issues).toEqual([
                    expect.objectContaining({
                        path: ['APP_HTTP_TRUSTED_PROXIES'],
                        code: 'custom',
                    }),
                ]);
            }
        );

        it('accepts a preset and CIDR list in APP_HTTP_TRUSTED_PROXIES', () => {
            const result = AppEnvSchema.parse({
                ...validEnv,
                APP_HTTP_TRUSTED_PROXIES: 'loopback,10.0.0.0/8',
            });

            expect(result.APP_HTTP_TRUSTED_PROXIES).toBe('loopback,10.0.0.0/8');
        });

        it.each([
            ['not a url', 'invalid_format'],
            ['http://localhost:3000/', 'custom'],
        ])('rejects FRONTEND_BASE_URL %s', (value, code) => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                FRONTEND_BASE_URL: value,
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['FRONTEND_BASE_URL'],
                    code,
                }),
            ]);
        });

        it.each([
            ['AUTH_JWT_ACCESS_TOKEN_JWKS_URI'],
            ['AUTH_JWT_REFRESH_TOKEN_JWKS_URI'],
        ])('rejects a %s that is not a URL', key => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                [key]: 'not a url',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: [key],
                    code: 'invalid_format',
                }),
            ]);
        });

        it('rejects a missing required variable', () => {
            const withoutDatabaseUrl = { ...validEnv };
            delete withoutDatabaseUrl.DATABASE_URL;
            const result = AppEnvSchema.safeParse(withoutDatabaseUrl);

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['DATABASE_URL'],
                    code: 'invalid_type',
                }),
            ]);
        });

        it.each([
            ['MFA_TOTP_ISSUER'],
            ['MFA_TOTP_ENCRYPTION_SECRET'],
            ['MFA_PASSKEY_RP_ID'],
            ['MFA_PASSKEY_ORIGINS'],
        ])('rejects a missing %s', key => {
            const withoutKey = { ...validEnv };
            delete withoutKey[key];
            const result = AppEnvSchema.safeParse(withoutKey);

            expect(result.error?.issues).toEqual([
                expect.objectContaining({ path: [key], code: 'invalid_type' }),
            ]);
        });

        it('rejects an empty APP_NAME', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_NAME: '',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['APP_NAME'],
                    code: 'too_small',
                }),
            ]);
        });

        it('rejects an APP_ENV outside EnumAppEnvironment', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: 'sandbox',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['APP_ENV'],
                    code: 'invalid_value',
                }),
            ]);
        });

        it('rejects an encryption secret that is not 64 base64url characters', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENCRYPTION_SECRET: 'a'.repeat(63),
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['APP_ENCRYPTION_SECRET'],
                    code: 'too_small',
                }),
            ]);
        });

        it('rejects an MFA encryption key with a character outside base64url', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                MFA_TOTP_ENCRYPTION_SECRET: `${'a'.repeat(63)}+`,
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['MFA_TOTP_ENCRYPTION_SECRET'],
                    code: 'invalid_format',
                }),
            ]);
        });

        it('rejects a boolean string that is not exactly true or false', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                LOGGER_ENABLED: 'TRUE',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['LOGGER_ENABLED'],
                    code: 'invalid_value',
                }),
            ]);
        });

        it('rejects a LOGGER_LEVEL outside EnumLoggerLevel', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                LOGGER_LEVEL: 'verbose',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['LOGGER_LEVEL'],
                    code: 'invalid_value',
                }),
            ]);
        });

        it('rejects an APP_HTTP_PORT that is not an integer', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_HTTP_PORT: '3000.5',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['APP_HTTP_PORT'],
                    code: 'invalid_type',
                }),
            ]);
        });

        it('rejects EMAIL_NO_REPLY_ADDRESS that is not an email address', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                EMAIL_NO_REPLY_ADDRESS: 'not-an-email',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['EMAIL_NO_REPLY_ADDRESS'],
                    code: 'custom',
                }),
            ]);
        });

        it('rejects EMAIL_SUPPORT_ADDRESS that is not an email address', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                EMAIL_SUPPORT_ADDRESS: 'not-an-email',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['EMAIL_SUPPORT_ADDRESS'],
                    code: 'custom',
                }),
            ]);
        });

        it('rejects a SENTRY_DSN that is not a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                SENTRY_DSN: 'not a url',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['SENTRY_DSN'],
                    code: 'invalid_format',
                }),
            ]);
        });

        it.each([
            ['SENTRY_TRACES_SAMPLE_RATE'],
            ['SENTRY_PROFILE_SESSION_SAMPLE_RATE'],
        ])('rejects a %s above 1 or below 0', key => {
            for (const [value, code] of [
                ['1.5', 'too_big'],
                ['-0.1', 'too_small'],
            ] as const) {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    [key]: value,
                });

                expect(result.error?.issues).toEqual([
                    expect.objectContaining({ path: [key], code }),
                ]);
            }
        });

        it.each([
            ['SENTRY_TRACES_SAMPLE_RATE'],
            ['SENTRY_PROFILE_SESSION_SAMPLE_RATE'],
        ])('accepts a %s of 0, 0.3, and 1, and parses blank as 0', key => {
            for (const [value, parsed] of [
                ['0', 0],
                ['0.3', 0.3],
                ['1', 1],
                ['', 0],
            ] as const) {
                const result = AppEnvSchema.parse({
                    ...validEnv,
                    [key]: value,
                });

                expect(result[key as keyof typeof result]).toBe(parsed);
            }
        });

        it.each([
            ['SENTRY_TRACES_SAMPLE_RATE'],
            ['SENTRY_PROFILE_SESSION_SAMPLE_RATE'],
        ])('rejects a missing %s', key => {
            const withoutKey = { ...validEnv };
            delete withoutKey[key];
            const result = AppEnvSchema.safeParse(withoutKey);

            expect(result.error?.issues).toEqual([
                expect.objectContaining({ path: [key], code: 'invalid_type' }),
            ]);
        });

        it('accepts a SENTRY_DSN that is a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                SENTRY_DSN: 'https://key@o0.ingest.sentry.io/1',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('optional third-party integrations', () => {
        const thirdPartyKeys = [
            'APP_HTTP_TRUSTED_PROXIES',
            'AUTH_SOCIAL_GOOGLE_CLIENT_ID',
            'AUTH_SOCIAL_GOOGLE_CLIENT_SECRET',
            'AUTH_SOCIAL_GITHUB_CLIENT_ID',
            'AUTH_SOCIAL_GITHUB_CLIENT_SECRET',
            'AWS_S3_ENDPOINT',
            'AWS_S3_PUBLIC_CDN_URL',
            'AWS_S3_PRIVATE_CDN_URL',
            'AWS_SES_IDENTITY_ARN',
            'AWS_SES_ENDPOINT',
            'AWS_SNS_ACCESS_KEY_ID',
            'AWS_SNS_SECRET_ACCESS_KEY',
            'AWS_SNS_REGION',
            'AWS_SNS_ENDPOINT',
            'AWS_SNS_SENDER_ID',
            'SENTRY_DSN',
            'FIREBASE_PROJECT_ID',
            'FIREBASE_CLIENT_EMAIL_ADDRESS',
            'FIREBASE_PRIVATE_KEY',
        ];

        it('parses every third-party key as empty to null', () => {
            const result = AppEnvSchema.parse({
                ...validEnv,
                ...buildBlankEnv(thirdPartyKeys),
            });

            for (const key of thirdPartyKeys) {
                expect(result).toHaveProperty(key, null);
            }
        });

        it('writes every third-party line of .env.example as a placeholder that parses empty to null', () => {
            const exampleThirdParty = readEnvExample(thirdPartyKeys);

            expect(Object.keys(exampleThirdParty)).toEqual(thirdPartyKeys);
            expect(isEveryEnvPlaceholder(exampleThirdParty)).toBe(true);

            const result = AppEnvSchema.parse({
                ...validEnv,
                ...buildBlankEnv(Object.keys(exampleThirdParty)),
            });
            for (const key of thirdPartyKeys) {
                expect(result).toHaveProperty(key, null);
            }
        });

        it('keeps .env.example on the same key set as the schema', () => {
            const example = readEnvExampleLines();

            expect(example.isKeyValueOnly).toBe(true);
            expect(example.keys.sort()).toEqual(
                Object.keys(AppEnvSchema.shape).sort()
            );
        });

        it('refuses the APP_ENCRYPTION_SECRET placeholder of .env.example', () => {
            const [example] = Object.values(
                readEnvExample(['APP_ENCRYPTION_SECRET'])
            );

            expect(example).toBe('<base64url64Characters>');
            expect(
                AppEnvSchema.safeParse({
                    ...validEnv,
                    APP_ENCRYPTION_SECRET: example,
                }).error?.issues
            ).toEqual([
                expect.objectContaining({
                    path: ['APP_ENCRYPTION_SECRET'],
                    code: 'too_small',
                }),
                expect.objectContaining({
                    path: ['APP_ENCRYPTION_SECRET'],
                    code: 'invalid_format',
                }),
            ]);
        });

        it('refuses the MFA_TOTP_ENCRYPTION_SECRET placeholder of .env.example', () => {
            const [example] = Object.values(
                readEnvExample(['MFA_TOTP_ENCRYPTION_SECRET'])
            );

            expect(example).toBe('<base64url64Characters>');
            expect(
                AppEnvSchema.safeParse({
                    ...validEnv,
                    MFA_TOTP_ENCRYPTION_SECRET: example,
                }).error?.issues
            ).toEqual([
                expect.objectContaining({
                    path: ['MFA_TOTP_ENCRYPTION_SECRET'],
                    code: 'too_small',
                }),
                expect.objectContaining({
                    path: ['MFA_TOTP_ENCRYPTION_SECRET'],
                    code: 'invalid_format',
                }),
            ]);
        });

        it('strips the removed EMAIL_ADMIN', () => {
            const result = AppEnvSchema.parse({
                ...validEnv,
                EMAIL_ADMIN: 'admin@mail.com',
            });

            expect(result).not.toHaveProperty('EMAIL_ADMIN');
        });
    });

    describe('required AWS and email keys', () => {
        const requiredKeys = [
            ['AWS_S3_ACCESS_KEY_ID', 'too_small'],
            ['AWS_S3_SECRET_ACCESS_KEY', 'too_small'],
            ['AWS_S3_REGION', 'too_small'],
            ['AWS_S3_PUBLIC_BUCKET', 'too_small'],
            ['AWS_S3_PRIVATE_BUCKET', 'too_small'],
            ['AWS_S3_PUBLIC_ARN', 'invalid_format'],
            ['AWS_S3_PRIVATE_ARN', 'invalid_format'],
            ['AWS_SES_ACCESS_KEY_ID', 'too_small'],
            ['AWS_SES_SECRET_ACCESS_KEY', 'too_small'],
            ['AWS_SES_REGION', 'too_small'],
            ['EMAIL_NO_REPLY_ADDRESS', 'custom'],
            ['EMAIL_SUPPORT_ADDRESS', 'custom'],
        ];

        it.each(requiredKeys)('rejects a missing %s', key => {
            const withoutKey = { ...validEnv };
            delete withoutKey[key];
            const result = AppEnvSchema.safeParse(withoutKey);

            expect(result.error?.issues).toEqual([
                expect.objectContaining({ path: [key], code: 'invalid_type' }),
            ]);
        });

        it.each(requiredKeys)('rejects an empty %s', (key, code) => {
            const result = AppEnvSchema.safeParse({ ...validEnv, [key]: '' });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({ path: [key], code }),
            ]);
        });

        it('accepts the set with no endpoint, CDN URL, IAM principal ARN, or SES identity ARN', () => {
            const result = AppEnvSchema.safeParse(validEnv);

            expect(result.success).toBe(true);
        });

        it('accepts the optional S3 and SES keys when set', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_S3_ENDPOINT: 'http://localhost:4566',
                AWS_S3_PUBLIC_CDN_URL: 'https://cdn.example.com',
                AWS_S3_PRIVATE_CDN_URL: 'https://private-cdn.example.com',
                AWS_SES_IDENTITY_ARN:
                    'arn:aws:ses:us-east-1:123456789012:identity/example.com',
                AWS_SES_ENDPOINT: 'http://localhost:4566',
                AWS_SNS_ENDPOINT: 'http://localhost:4566',
                AWS_SNS_SENDER_ID: 'ACK',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('AWS_SES_IDENTITY_ARN', () => {
        it('accepts an SES identity ARN for an email address identity', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SES_IDENTITY_ARN:
                    'arn:aws:ses:eu-west-1:123456789012:identity/noreply@example.com',
            });

            expect(result.success).toBe(true);
        });

        for (const arn of [
            'arn:aws:iam::123456789012:user/ses',
            'arn:aws:ses:us-east-1:123456789012:configuration-set/default',
            'arn:aws:ses:us-east-1:1:identity/example.com',
            'arn:aws:ses:us-east-1:123456789012:identity/',
            'example.com',
        ]) {
            it(`rejects AWS_SES_IDENTITY_ARN ${arn}`, () => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    AWS_SES_IDENTITY_ARN: arn,
                });

                expect(result.error?.issues).toEqual([
                    expect.objectContaining({
                        path: ['AWS_SES_IDENTITY_ARN'],
                        code: 'invalid_format',
                    }),
                ]);
            });
        }
    });

    describe('AWS_S3_PUBLIC_ARN and AWS_S3_PRIVATE_ARN', () => {
        for (const key of ['AWS_S3_PUBLIC_ARN', 'AWS_S3_PRIVATE_ARN']) {
            for (const arn of [
                'arn:aws:s3:::ack-public',
                'arn:aws-cn:s3:::ack-public',
                'arn:aws-us-gov:s3:::my.bucket-1',
            ]) {
                it(`accepts ${key} ${arn}`, () => {
                    const result = AppEnvSchema.safeParse({
                        ...validEnv,
                        [key]: arn,
                    });

                    expect(result.success).toBe(true);
                });
            }

            for (const arn of [
                'arn:aws:ses:us-east-1:123456789012:identity/example.com',
                'my-bucket',
                'arn:aws:s3:::',
                'arn:aws:s3:::My_Bucket',
                'arn:aws:s3:::bucket/key',
                'arn:gcp:s3:::bucket',
            ]) {
                it(`rejects ${key} ${arn}`, () => {
                    const result = AppEnvSchema.safeParse({
                        ...validEnv,
                        [key]: arn,
                    });

                    expect(result.error?.issues).toEqual([
                        expect.objectContaining({
                            path: [key],
                            code: 'invalid_format',
                        }),
                    ]);
                });
            }
        }
    });

    describe('Firebase refinement', () => {
        const firebaseComplete = {
            FIREBASE_PROJECT_ID: 'project',
            FIREBASE_CLIENT_EMAIL_ADDRESS:
                'firebase@project.iam.gserviceaccount.com',
            FIREBASE_PRIVATE_KEY: 'private-key',
        };
        const firebaseKeys = Object.keys(firebaseComplete);

        it('accepts all three keys together', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                ...firebaseComplete,
            });

            expect(result.success).toBe(true);
        });

        for (const trigger of firebaseKeys) {
            it(`requires the other two keys when only ${trigger} is set`, () => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    [trigger]:
                        firebaseComplete[
                            trigger as keyof typeof firebaseComplete
                        ],
                });

                const expected = [];
                for (const key of omitKey(firebaseKeys, trigger)) {
                    expected.push(
                        expect.objectContaining({ code: 'custom', path: [key] })
                    );
                }

                expect(result.error?.issues).toEqual(expected);
            });
        }

        it('rejects a FIREBASE_CLIENT_EMAIL_ADDRESS that is not an email address', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                ...firebaseComplete,
                FIREBASE_CLIENT_EMAIL_ADDRESS: 'not-an-email',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['FIREBASE_CLIENT_EMAIL_ADDRESS'],
                    code: 'custom',
                }),
            ]);
        });

        it('does not trigger on empty keys', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                FIREBASE_PROJECT_ID: '',
                FIREBASE_CLIENT_EMAIL_ADDRESS: '',
                FIREBASE_PRIVATE_KEY: '',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('SNS refinement', () => {
        const snsComplete = {
            AWS_SNS_ACCESS_KEY_ID: 'sns-key',
            AWS_SNS_SECRET_ACCESS_KEY: 'sns-secret',
            AWS_SNS_REGION: 'ap-southeast-1',
        };
        const snsKeys = Object.keys(snsComplete);

        it('accepts no SNS key', () => {
            const result = AppEnvSchema.safeParse(validEnv);

            expect(result.success).toBe(true);
        });

        it('accepts all three keys together', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                ...snsComplete,
            });

            expect(result.success).toBe(true);
        });

        for (const trigger of snsKeys) {
            it(`requires the other two keys when only ${trigger} is set`, () => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    [trigger]: snsComplete[trigger as keyof typeof snsComplete],
                });

                const expected = [];
                for (const key of omitKey(snsKeys, trigger)) {
                    expected.push(
                        expect.objectContaining({
                            code: 'custom',
                            path: [key],
                            message: `${key} is required when an SNS key is set`,
                        })
                    );
                }

                expect(result.error?.issues).toEqual(expected);
            });
        }

        it('does not trigger on empty keys', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SNS_ACCESS_KEY_ID: '',
                AWS_SNS_SECRET_ACCESS_KEY: '',
                AWS_SNS_REGION: '',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('social sign-in', () => {
        it('accepts a Google client id with its secret', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GOOGLE_CLIENT_ID: 'google-client-id',
                AUTH_SOCIAL_GOOGLE_CLIENT_SECRET: 'google-client-secret',
            });

            expect(result.success).toBe(true);
        });

        it('requires the Google client secret once the client id is set', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GOOGLE_CLIENT_ID: 'google-client-id',
                AUTH_SOCIAL_GOOGLE_CLIENT_SECRET: null,
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AUTH_SOCIAL_GOOGLE_CLIENT_SECRET'],
                    code: 'custom',
                    message:
                        'AUTH_SOCIAL_GOOGLE_CLIENT_SECRET is required when a Google sign-in key is set',
                }),
            ]);
        });

        it('requires the Google client id once the client secret is set', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GOOGLE_CLIENT_ID: null,
                AUTH_SOCIAL_GOOGLE_CLIENT_SECRET: 'google-client-secret',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AUTH_SOCIAL_GOOGLE_CLIENT_ID'],
                    code: 'custom',
                    message:
                        'AUTH_SOCIAL_GOOGLE_CLIENT_ID is required when a Google sign-in key is set',
                }),
            ]);
        });

        it('does not trigger on empty Google keys', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GOOGLE_CLIENT_ID: '',
                AUTH_SOCIAL_GOOGLE_CLIENT_SECRET: '',
            });

            expect(result.success).toBe(true);
        });

        it('accepts a GitHub client id with its secret', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GITHUB_CLIENT_ID: 'github-client-id',
                AUTH_SOCIAL_GITHUB_CLIENT_SECRET: 'github-client-secret',
            });

            expect(result.success).toBe(true);
        });

        it('requires the GitHub client secret once the client id is set', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GITHUB_CLIENT_ID: 'github-client-id',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AUTH_SOCIAL_GITHUB_CLIENT_SECRET'],
                    code: 'custom',
                    message:
                        'AUTH_SOCIAL_GITHUB_CLIENT_SECRET is required when a GitHub sign-in key is set',
                }),
            ]);
        });

        it('requires the GitHub client id once the client secret is set', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GITHUB_CLIENT_SECRET: 'github-client-secret',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AUTH_SOCIAL_GITHUB_CLIENT_ID'],
                    code: 'custom',
                    message:
                        'AUTH_SOCIAL_GITHUB_CLIENT_ID is required when a GitHub sign-in key is set',
                }),
            ]);
        });

        it('does not trigger on empty GitHub keys', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AUTH_SOCIAL_GITHUB_CLIENT_ID: '',
                AUTH_SOCIAL_GITHUB_CLIENT_SECRET: '',
            });

            expect(result.success).toBe(true);
        });

        it('parses the Google id to null when blank', () => {
            const result = AppEnvSchema.parse({
                ...validEnv,
                AUTH_SOCIAL_GOOGLE_CLIENT_ID: '',
                AUTH_SOCIAL_GOOGLE_CLIENT_SECRET: '',
            });

            expect(result.AUTH_SOCIAL_GOOGLE_CLIENT_ID).toBeNull();
        });
    });

    describe('AWS_S3_ENDPOINT', () => {
        it('parses a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_S3_ENDPOINT: 'http://localhost:4566',
            });

            expect(result.success).toBe(true);
        });

        it('rejects a value that is not a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_S3_ENDPOINT: 'not a url',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AWS_S3_ENDPOINT'],
                    code: 'invalid_format',
                }),
            ]);
        });

        it('rejects a URL with a trailing slash', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_S3_ENDPOINT: 'http://localhost:4566/',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AWS_S3_ENDPOINT'],
                    code: 'custom',
                }),
            ]);
        });

        it('parses when absent', () => {
            const result = AppEnvSchema.safeParse(validEnv);

            expect(result.success).toBe(true);
        });

        it('parses an empty value', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_S3_ENDPOINT: '',
            });

            expect(result.success).toBe(true);
        });
    });

    describe.each(['AWS_S3_PUBLIC_CDN_URL', 'AWS_S3_PRIVATE_CDN_URL'])(
        '%s',
        key => {
            it('parses a full URL', () => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    [key]: 'https://cdn.example.com',
                });

                expect(result.success).toBe(true);
            });

            it('rejects a bare host', () => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    [key]: 'cdn.example.com',
                });

                expect(result.error?.issues).toEqual([
                    expect.objectContaining({
                        path: [key],
                        code: 'invalid_format',
                    }),
                ]);
            });

            it('rejects a URL with a trailing slash', () => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    [key]: 'https://cdn.example.com/',
                });

                expect(result.error?.issues).toEqual([
                    expect.objectContaining({ path: [key], code: 'custom' }),
                ]);
            });
        }
    );

    describe('AWS_SES_ENDPOINT', () => {
        it('parses a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SES_ENDPOINT: 'http://localhost:4566',
            });

            expect(result.success).toBe(true);
        });

        it('rejects a value that is not a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SES_ENDPOINT: 'not a url',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AWS_SES_ENDPOINT'],
                    code: 'invalid_format',
                }),
            ]);
        });

        it('rejects a URL with a trailing slash', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SES_ENDPOINT: 'http://localhost:4566/',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AWS_SES_ENDPOINT'],
                    code: 'custom',
                }),
            ]);
        });

        it('parses when absent', () => {
            const result = AppEnvSchema.safeParse(validEnv);

            expect(result.success).toBe(true);
        });

        it('parses an empty value', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SES_ENDPOINT: '',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('AWS_SNS_ENDPOINT', () => {
        it('parses a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SNS_ENDPOINT: 'http://localhost:4566',
            });

            expect(result.success).toBe(true);
        });

        it('rejects a value that is not a URL', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SNS_ENDPOINT: 'not a url',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AWS_SNS_ENDPOINT'],
                    code: 'invalid_format',
                }),
            ]);
        });

        it('rejects a URL with a trailing slash', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SNS_ENDPOINT: 'http://localhost:4566/',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['AWS_SNS_ENDPOINT'],
                    code: 'custom',
                }),
            ]);
        });

        it('parses when absent', () => {
            const result = AppEnvSchema.safeParse(validEnv);

            expect(result.success).toBe(true);
        });

        it('parses an empty value', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                AWS_SNS_ENDPOINT: '',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('database debug refinement', () => {
        it('rejects DATABASE_DEBUG_ENABLED true in production', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.production,
                APP_HTTP_TRUSTED_PROXIES: 'loopback',
                REQUEST_CORS_ALLOWED_ORIGINS: 'https://a.example.com',
                DATABASE_DEBUG_ENABLED: 'true',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['DATABASE_DEBUG_ENABLED'],
                    code: 'custom',
                }),
            ]);
        });

        it('parses DATABASE_DEBUG_ENABLED false in production', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.production,
                APP_HTTP_TRUSTED_PROXIES: 'loopback',
                REQUEST_CORS_ALLOWED_ORIGINS: 'https://a.example.com',
                DATABASE_DEBUG_ENABLED: 'false',
            });

            expect(result.success).toBe(true);
        });

        it('parses DATABASE_DEBUG_ENABLED true in local', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.local,
                DATABASE_DEBUG_ENABLED: 'true',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('CORS origin refinement', () => {
        it('rejects a wildcard origin in production', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.production,
                APP_HTTP_TRUSTED_PROXIES: 'loopback',
                REQUEST_CORS_ALLOWED_ORIGINS: '*',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['REQUEST_CORS_ALLOWED_ORIGINS'],
                    code: 'custom',
                }),
            ]);
        });

        it('rejects a wildcard among listed origins in production', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.production,
                APP_HTTP_TRUSTED_PROXIES: 'loopback',
                REQUEST_CORS_ALLOWED_ORIGINS: 'https://a.example.com, *',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['REQUEST_CORS_ALLOWED_ORIGINS'],
                    code: 'custom',
                }),
            ]);
        });

        it.each(['*.example.com', 'https://a.example.com'])(
            'parses %s in production',
            origin => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    APP_ENV: EnumAppEnvironment.production,
                    APP_HTTP_TRUSTED_PROXIES: 'loopback',
                    REQUEST_CORS_ALLOWED_ORIGINS: origin,
                });

                expect(result.success).toBe(true);
            }
        );

        it('parses a wildcard origin in local', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.local,
                REQUEST_CORS_ALLOWED_ORIGINS: '*',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('trusted proxy refinement', () => {
        it('rejects an empty APP_HTTP_TRUSTED_PROXIES in production', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.production,
                REQUEST_CORS_ALLOWED_ORIGINS: 'https://a.example.com',
                APP_HTTP_TRUSTED_PROXIES: '',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['APP_HTTP_TRUSTED_PROXIES'],
                    code: 'custom',
                }),
            ]);
        });

        it('parses APP_HTTP_TRUSTED_PROXIES loopback in production', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.production,
                REQUEST_CORS_ALLOWED_ORIGINS: 'https://a.example.com',
                APP_HTTP_TRUSTED_PROXIES: 'loopback',
            });

            expect(result.success).toBe(true);
        });

        it.each([
            EnumAppEnvironment.local,
            EnumAppEnvironment.development,
            EnumAppEnvironment.staging,
        ])('parses an empty APP_HTTP_TRUSTED_PROXIES in %s', appEnv => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: appEnv,
                APP_HTTP_TRUSTED_PROXIES: '',
            });

            expect(result.success).toBe(true);
        });
    });

    describe('MFA root secret', () => {
        it('rejects a missing MFA_TOTP_ENCRYPTION_SECRET when only the former MFA_ENCRYPTION_KEY is set', () => {
            const withFormerKey = { ...validEnv };
            delete withFormerKey.MFA_TOTP_ENCRYPTION_SECRET;
            const result = AppEnvSchema.safeParse({
                ...withFormerKey,
                MFA_ENCRYPTION_KEY: encryptionSecret,
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['MFA_TOTP_ENCRYPTION_SECRET'],
                    code: 'invalid_type',
                }),
            ]);
        });

        it('keeps no MFA_ENCRYPTION_KEY in the parsed env', () => {
            const result = AppEnvSchema.parse({
                ...validEnv,
                MFA_ENCRYPTION_KEY: encryptionSecret,
            });

            expect(result).not.toHaveProperty('MFA_ENCRYPTION_KEY');
        });
    });

    describe('MFA_PASSKEY_ORIGINS refinement', () => {
        const rpId = 'example.test';

        it('parses exact origins, a subdomain wildcard under the RP ID, an android key hash, and a local http origin', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                MFA_PASSKEY_RP_ID: rpId,
                MFA_PASSKEY_ORIGINS:
                    ' https://example.test, https://*.example.test,android:apk-key-hash:x,http://localhost:3000,, ',
            });

            expect(result.success).toBe(true);
        });

        it('parses a wildcard whose domain lies under the RP ID', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                MFA_PASSKEY_RP_ID: rpId,
                MFA_PASSKEY_ORIGINS: 'https://*.app.example.test',
            });

            expect(result.success).toBe(true);
        });

        it.each([
            ['a wildcard with no domain', 'https://*'],
            ['a trailing slash', 'https://example.test/'],
            ['a path', 'https://example.test/app'],
            ['a missing scheme', 'example.test'],
            ['an http wildcard', 'http://*.example.test'],
            ['a wildcard outside the RP ID', 'https://*.other.test'],
            [
                'a wildcard that only ends with the RP ID text',
                'https://*.notexample.test',
            ],
            ['an empty android key hash', 'android:apk-key-hash:'],
            ['an origin with a non-ASCII host', 'https://exämple.test'],
            ['only separators', ' , '],
        ])('rejects %s', (_label, origins) => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                MFA_PASSKEY_RP_ID: rpId,
                MFA_PASSKEY_ORIGINS: origins,
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['MFA_PASSKEY_ORIGINS'],
                    code: 'custom',
                }),
            ]);
        });

        it.each([
            [EnumAppEnvironment.local],
            [EnumAppEnvironment.development],
            [EnumAppEnvironment.staging],
        ])('parses a bare wildcard outside production in %s', appEnv => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: appEnv,
                MFA_PASSKEY_RP_ID: rpId,
                MFA_PASSKEY_ORIGINS: '*',
            });

            expect(result.success).toBe(true);
        });

        it('parses a bare wildcard among listed origins outside production', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                APP_ENV: EnumAppEnvironment.development,
                MFA_PASSKEY_RP_ID: rpId,
                MFA_PASSKEY_ORIGINS: '*,https://example.test',
            });

            expect(result.success).toBe(true);
        });

        it.each([['*'], ['*,https://example.test']])(
            'rejects the origins %s in production',
            origins => {
                const result = AppEnvSchema.safeParse({
                    ...validEnv,
                    APP_ENV: EnumAppEnvironment.production,
                    APP_HTTP_TRUSTED_PROXIES: 'loopback',
                    REQUEST_CORS_ALLOWED_ORIGINS: 'https://a.example.com',
                    MFA_PASSKEY_RP_ID: rpId,
                    MFA_PASSKEY_ORIGINS: origins,
                });

                expect(result.error?.issues).toEqual([
                    expect.objectContaining({
                        path: ['MFA_PASSKEY_ORIGINS'],
                        code: 'custom',
                    }),
                ]);
            }
        );

        it('names the refused entry in the message', () => {
            const result = AppEnvSchema.safeParse({
                ...validEnv,
                MFA_PASSKEY_RP_ID: rpId,
                MFA_PASSKEY_ORIGINS: 'https://example.test,https://*',
            });

            expect(result.error?.issues).toEqual([
                expect.objectContaining({
                    path: ['MFA_PASSKEY_ORIGINS'],
                    code: 'custom',
                    message: expect.stringContaining('https://*'),
                }),
            ]);
        });
    });
});
