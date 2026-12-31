import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { Prisma } from '@generated/prisma-client/client';
import { v7, validate } from 'uuid';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';

describe('DatabaseUtil', () => {
    let util: DatabaseUtil;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                DatabaseUtil,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        'database.connectTimeoutInMs': 5000,
                        'database.poolTimeoutInMs': 5000,
                    }),
                },
            ],
        }).compile();

        util = module.get(DatabaseUtil);
    });

    describe('buildClientUrl', () => {
        it('appends both timeouts with a question mark to a url with no query', () => {
            expect(util.buildClientUrl('postgresql://h:5432/db')).toBe(
                'postgresql://h:5432/db?connect_timeout=5&pool_timeout=5'
            );
        });

        it('appends both timeouts with an ampersand to a url with a query', () => {
            expect(
                util.buildClientUrl('postgresql://h:5432/db?schema=public')
            ).toBe(
                'postgresql://h:5432/db?schema=public&connect_timeout=5&pool_timeout=5'
            );
        });

        it('carries the configured connect and pool timeouts rounded up to whole seconds', async () => {
            const module: TestingModule = await Test.createTestingModule({
                providers: [
                    DatabaseUtil,
                    {
                        provide: ConfigService,
                        useValue: buildConfigService({
                            'database.connectTimeoutInMs': 2000,
                            'database.poolTimeoutInMs': 1500,
                        }),
                    },
                ],
            }).compile();

            expect(
                module
                    .get(DatabaseUtil)
                    .buildClientUrl('postgresql://h:5432/db')
            ).toBe('postgresql://h:5432/db?connect_timeout=2&pool_timeout=2');
        });
    });

    describe('checkIdIsValid', () => {
        it('returns true for a valid UUID string', () => {
            const id = v7();

            expect(util.checkIdIsValid(id)).toBe(true);
        });

        it('returns false for an invalid UUID string', () => {
            expect(util.checkIdIsValid('not-a-uuid')).toBe(false);
        });
    });

    describe('censorUrl', () => {
        it('masks the password and keeps the first letter of the username', () => {
            expect(
                util.censorUrl('postgresql://admin:hunter2@localhost:5432/ack')
            ).toBe('postgresql://a***@localhost:5432/ack');
        });

        it('keeps every host of a multi-host url and drops the query', () => {
            expect(
                util.censorUrl(
                    'postgresql://admin:hunter2@h1:5432,h2:5432,h3:5432/ack?target_session_attrs=read-write'
                )
            ).toBe('postgresql://a***@h1:5432,h2:5432,h3:5432/ack');
        });

        it('keeps a url without credentials as is, minus the query', () => {
            expect(
                util.censorUrl('postgresql://localhost:5432/ack?schema=public')
            ).toBe('postgresql://localhost:5432/ack');
        });

        it('masks the password of a url that has no path', () => {
            expect(
                util.censorUrl('postgresql://admin:hunter2@localhost:5432')
            ).toBe('postgresql://a***@localhost:5432');
        });

        it('keeps a url without credentials and without a path as is', () => {
            expect(util.censorUrl('postgresql://localhost:5432')).toBe(
                'postgresql://localhost:5432'
            );
        });

        it('drops an empty username together with the password', () => {
            expect(
                util.censorUrl('postgresql://:hunter2@localhost:5432/ack')
            ).toBe('postgresql://localhost:5432/ack');
        });

        it('handles the postgres scheme', () => {
            expect(
                util.censorUrl('postgres://admin:hunter2@db.example.com/ack')
            ).toBe('postgres://a***@db.example.com/ack');
        });

        it('returns the censored value for a string that is not a url', () => {
            expect(util.censorUrl('not a url')).toBe('***');
        });
    });

    describe('createId', () => {
        it('returns a fresh, valid UUID every call', () => {
            const first = util.createId();
            const second = util.createId();

            expect(validate(first)).toBe(true);
            expect(validate(second)).toBe(true);
            expect(first).not.toBe(second);
        });
    });

    describe('isUniqueCollision', () => {
        it('returns false when the error is not a Prisma known-request error', () => {
            const result = util.isUniqueCollision(new Error('boom'), 'email');

            expect(result).toBe(false);
        });

        it('returns false when the error code is not P2002', () => {
            const error = new Prisma.PrismaClientKnownRequestError('boom', {
                code: 'P2025',
                clientVersion: '6.19.0',
                meta: { target: ['email'] },
            });

            expect(util.isUniqueCollision(error, 'email')).toBe(false);
        });

        it('returns true when a P2002 array target names the field, case-insensitively', () => {
            const error = new Prisma.PrismaClientKnownRequestError('boom', {
                code: 'P2002',
                clientVersion: '6.19.0',
                meta: { target: ['User_Email_key'] },
            });

            expect(util.isUniqueCollision(error, 'email')).toBe(true);
        });

        it('returns true when a P2002 string target names the field', () => {
            const error = new Prisma.PrismaClientKnownRequestError('boom', {
                code: 'P2002',
                clientVersion: '6.19.0',
                meta: { target: 'email' },
            });

            expect(util.isUniqueCollision(error, 'email')).toBe(true);
        });

        it('returns false when the P2002 target names a different field', () => {
            const error = new Prisma.PrismaClientKnownRequestError('boom', {
                code: 'P2002',
                clientVersion: '6.19.0',
                meta: { target: ['username'] },
            });

            expect(util.isUniqueCollision(error, 'email')).toBe(false);
        });

        it('returns false when the P2002 error carries no meta target', () => {
            const error = new Prisma.PrismaClientKnownRequestError('boom', {
                code: 'P2002',
                clientVersion: '6.19.0',
            });

            expect(util.isUniqueCollision(error, 'email')).toBe(false);
        });
    });

    describe('isUnavailableError', () => {
        it('returns true for a Prisma initialization error', () => {
            const error = new Prisma.PrismaClientInitializationError(
                "Can't reach database server",
                '6.19.0'
            );

            expect(util.isUnavailableError(error)).toBe(true);
        });

        it.each(['P1001', 'P1002', 'P1008', 'P1017', 'P2024'])(
            'returns true for a %s error',
            code => {
                const error = new Prisma.PrismaClientKnownRequestError('boom', {
                    code,
                    clientVersion: '6.19.0',
                });

                expect(util.isUnavailableError(error)).toBe(true);
            }
        );

        it.each([
            "Raw query failed. Can't reach database server at localhost:5432",
            'Raw query failed. Timed out fetching a new connection from the connection pool.',
        ])('returns true for a P2010 error with the message %s', message => {
            const error = new Prisma.PrismaClientKnownRequestError(message, {
                code: 'P2010',
                clientVersion: '6.19.0',
            });

            expect(util.isUnavailableError(error)).toBe(true);
        });

        it('returns false for a P2010 error with another message', () => {
            const error = new Prisma.PrismaClientKnownRequestError(
                'Raw query failed. Code: 42601, Message: syntax error',
                { code: 'P2010', clientVersion: '6.19.0' }
            );

            expect(util.isUnavailableError(error)).toBe(false);
        });

        it('returns false for a P2002 error', () => {
            const error = new Prisma.PrismaClientKnownRequestError(
                "Can't reach database server",
                { code: 'P2002', clientVersion: '6.19.0' }
            );

            expect(util.isUnavailableError(error)).toBe(false);
        });

        it('returns false for a Prisma validation error', () => {
            const error = new Prisma.PrismaClientValidationError(
                "Can't reach database server",
                { clientVersion: '6.19.0' }
            );

            expect(util.isUnavailableError(error)).toBe(false);
        });

        it('returns false for a plain error', () => {
            const error = new Error("Can't reach database server");

            expect(util.isUnavailableError(error)).toBe(false);
        });
    });

    describe('toPlainObject', () => {
        it('deep-clones the object into a distinct, structurally equal instance', () => {
            const data = { a: 1, nested: { b: 2 } };

            const result = util.toPlainObject(data);

            expect(result).toEqual(data);
            expect(result).not.toBe(data);
        });

        it('returns Prisma.DbNull for null', () => {
            expect(util.toPlainObject(null)).toBe(Prisma.DbNull);
        });
    });
});
