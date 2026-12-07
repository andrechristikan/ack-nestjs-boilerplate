import { buildActivityLogCreateManyEffect } from '@test/unit/helpers/test.unit.activity-log-effect.helper';
import type { IActivityLogCreateManyEffect } from '@modules/activity-log/interfaces/activity-log.interface';
import type { INotificationNotifyEffect } from '@modules/notification/interfaces/notification.interface';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { MessageService } from '@common/message/services/message.service';
import { ConfigService } from '@nestjs/config';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import type { ForgotPassword } from '@generated/prisma-client/client';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperHashService } from '@common/helper/services/helper.hash.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import {
    buildApiKeyContext,
    buildRequestContext,
    buildUser,
} from '@test/unit/helpers/test.unit.request.helper';
import { AuthPasswordService } from '@modules/auth/services/auth.password.service';
import type {
    IAuthPassword,
    IAuthPasswordTemporary,
} from '@modules/auth/interfaces/auth.interface';
import {
    EnumFeatureFlagKey,
    EnumFeatureFlagMetadataKey,
} from '@modules/feature-flag/enums/feature-flag.enum';
import { FeatureFlagNotConfiguredException } from '@modules/feature-flag/exceptions/feature-flag.not-configured.exception';
import { FeatureFlagService } from '@modules/feature-flag/services/feature-flag.service';
import { buildDeferred } from '@test/unit/helpers/test.unit.deferred.helper';
import { stubPasswordMetadataNumbers } from '@test/unit/helpers/test.unit.feature-flag.helper';
import { EnumUserStatusCodeError } from '@modules/user/enums/user.status-code.enum';
import { UserTokenInvalidException } from '@modules/user/exceptions/user.token-invalid.exception';
import type {
    IUser,
    IUserForgotPassword,
    IUserForgotPasswordCreate,
    IUserPasswordAttemptLimit,
} from '@modules/user/interfaces/user.interface';
import { UserForgotPasswordRepository } from '@modules/user/repositories/user.forgot-password.repository';
import { UserRepository } from '@modules/user/repositories/user.repository';
import { UserService } from '@modules/user/services/user.service';
import { UserPasswordService } from '@modules/user/services/user.password.service';
import { UserUtil } from '@modules/user/utils/user.util';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import {
    EnumActivityLogProcess,
    EnumActivityLogQueue,
} from '@modules/activity-log/enums/activity-log.enum';
import { OutboxService } from '@common/outbox/services/outbox.service';
import {
    EnumNotificationKind,
    EnumNotificationLoginLockedMethod,
    EnumNotificationProcess,
    EnumNotificationQueue,
} from '@modules/notification/enums/notification.enum';
import { NotificationQueue } from '@modules/notification/queues/notification.queue';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { TestUnitUserConfigValues } from '@test/unit/helpers/test.unit.user.helper';

describe('UserPasswordService', () => {
    const userForgotPasswordRepository: MockProxy<UserForgotPasswordRepository> =
        mock<UserForgotPasswordRepository>();
    const userRepository: MockProxy<UserRepository> = mock<UserRepository>();
    const messageService: MockProxy<MessageService> = mock<MessageService>();
    const userService: MockProxy<UserService> = mock<UserService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const notificationQueue: MockProxy<NotificationQueue> =
        mock<NotificationQueue>();
    const featureFlagService: MockProxy<FeatureFlagService> =
        mock<FeatureFlagService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();

    const authPasswordService: MockProxy<AuthPasswordService> =
        mock<AuthPasswordService>();

    let service: UserPasswordService;
    let helperStringService: HelperStringService;

    const tx = {} as IDatabaseTransactionClient;
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const usedAt = new Date('2026-03-01T00:00:00.000Z');
    const now = new Date('2026-03-01T00:00:00.000Z');

    const configValues: Record<string, unknown> = {
        ...TestUnitUserConfigValues,
        'frontend.baseUrl': 'https://example.com',
        'forgotPassword.reference.prefix': 'FGT',
        'forgotPassword.reference.length': 8,
        'forgotPassword.expiresInMinutes': 15,
        'forgotPassword.tokenLength': 32,
        'forgotPassword.resendInMinutes': 5,
        'forgotPassword.retentionInMs': 7776000000,
        'forgotPassword.linkPattern':
            '{frontendBaseUrl}/forgot-password?token={token}',
    };

    const baseUser: IUser = {
        ...buildUser('user-hollow', 'hollow@example.com'),
        password: 'hashed-password',
    };

    const forgot: IUserForgotPasswordCreate = {
        reference: 'FGT-hollow',
        expiredAt: new Date('2026-03-01T00:15:00.000Z'),
        token: 'raw-token',
        hashedToken:
            '34d328009b123fbbb0dc93f18b3e6de1ecf7b1a5783c33dff7ffe1926f09e943',
        expiredInMinutes: 15,
        resendInMinutes: 5,
        link: 'https://example.com/forgot-password?token=raw-token',
    };

    beforeAll(() => {
        vi.useFakeTimers();
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        vi.setSystemTime(now);

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserPasswordService,
                {
                    provide: UserForgotPasswordRepository,
                    useValue: userForgotPasswordRepository,
                },
                { provide: UserRepository, useValue: userRepository },
                UserUtil,
                HelperHashService,
                HelperStringService,
                HelperDateService,
                { provide: UserService, useValue: userService },
                { provide: OutboxService, useValue: outboxService },
                { provide: NotificationQueue, useValue: notificationQueue },
                { provide: AuthPasswordService, useValue: authPasswordService },
                { provide: FeatureFlagService, useValue: featureFlagService },
                {
                    provide: ActivityLogQueue,
                    useValue: activityLogQueue,
                },
                { provide: MessageService, useValue: messageService },
                {
                    provide: ConfigService,
                    useValue: buildConfigService(configValues),
                },
            ],
        }).compile();
        service = module.get(UserPasswordService);
        helperStringService = module.get(HelperStringService);
    });

    describe('assertPasswordAttemptAvailable', () => {
        it('throws UserPasswordAttemptMaxException when the lock ends later than now', () => {
            expect(() =>
                service.assertPasswordAttemptAvailable({
                    ...baseUser,
                    passwordLockedUntil: new Date('2026-03-01T00:10:00.000Z'),
                })
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.passwordAttemptMax,
                })
            );
        });

        it('returns when the lock ended before now', () => {
            expect(() =>
                service.assertPasswordAttemptAvailable({
                    ...baseUser,
                    passwordLockedUntil: new Date('2026-02-28T23:50:00.000Z'),
                })
            ).not.toThrow();
        });

        it('returns when the user holds no lock', () => {
            expect(() =>
                service.assertPasswordAttemptAvailable(baseUser)
            ).not.toThrow();
        });
    });

    describe('assertPasswordNotLocked', () => {
        it('throws UserPasswordAttemptMaxException when the counted failure locked sign-in', () => {
            expect(() => service.assertPasswordNotLocked(true)).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.passwordAttemptMax,
                })
            );
        });

        it('returns when the counted failure did not lock', () => {
            expect(() => service.assertPasswordNotLocked(false)).not.toThrow();
        });
    });

    describe('assertPasswordSet', () => {
        it('throws UserPasswordNotSetException for a passwordless user', () => {
            expect(() =>
                service.assertPasswordSet({ ...baseUser, password: null })
            ).toThrow(
                expect.objectContaining({
                    module: 'user',
                    statusCode: EnumUserStatusCodeError.passwordNotSet,
                })
            );
        });

        it('returns for a user holding a password hash', () => {
            expect(() => service.assertPasswordSet(baseUser)).not.toThrow();
        });
    });

    describe('getCredential', () => {
        it('returns the user with its password hash', () => {
            expect(service.getCredential(baseUser)).toEqual({
                user: baseUser,
                hashedPassword: 'hashed-password',
            });
        });

        it('returns null for a passwordless user', () => {
            expect(
                service.getCredential({ ...baseUser, password: null })
            ).toBeNull();
        });
    });

    describe('resetPasswordAttemptInTx', () => {
        it('resets the counter and lock of the user on the given transaction', async () => {
            userService.resetPasswordAttemptInTx.mockResolvedValue();

            await expect(
                service.resetPasswordAttemptInTx(tx, 'user-hollow')
            ).resolves.toBeUndefined();

            expect(userService.resetPasswordAttemptInTx).toHaveBeenCalledWith(
                tx,
                'user-hollow'
            );
        });
    });

    describe('createTemporaryPassword', () => {
        it('draws a random password and hashes it as a temporary one', async () => {
            const password: IAuthPasswordTemporary = {
                passwordHash: 'hashed',
                passwordExpired: new Date('2026-03-01T01:00:00.000Z'),
                passwordCreated: now,
                passwordPeriodExpired: new Date('2026-05-30T00:00:00.000Z'),
            };
            authPasswordService.createRandom.mockReturnValue('random-password');
            authPasswordService.create.mockResolvedValue(password);

            await expect(service.createTemporaryPassword()).resolves.toEqual({
                password,
                passwordString: 'random-password',
            });

            expect(authPasswordService.create).toHaveBeenCalledWith(
                'random-password',
                { temporary: true }
            );
        });
    });

    describe('getPasswordAttemptLimit', () => {
        beforeEach(() => {
            stubPasswordMetadataNumbers(featureFlagService, 5, 15);
        });

        it.each([
            { maxAttempts: 3, minutes: 5, end: '2026-03-01T00:05:00.000Z' },
            { maxAttempts: 8, minutes: 30, end: '2026-03-01T00:30:00.000Z' },
        ])(
            'reads $maxAttempts attempts and a $minutes minute lock from the loginWithCredential flag',
            async ({ maxAttempts, minutes, end }) => {
                stubPasswordMetadataNumbers(
                    featureFlagService,
                    maxAttempts,
                    minutes
                );

                await expect(
                    service.getPasswordAttemptLimit()
                ).resolves.toEqual({ maxAttempts, lockedUntil: new Date(end) });

                expect(
                    featureFlagService.getMetadataNumber
                ).toHaveBeenCalledWith(
                    EnumFeatureFlagKey.loginWithCredential,
                    EnumFeatureFlagMetadataKey.passwordMaxAttempts
                );
                expect(
                    featureFlagService.getMetadataNumber
                ).toHaveBeenCalledWith(
                    EnumFeatureFlagKey.loginWithCredential,
                    EnumFeatureFlagMetadataKey.passwordLockDurationInMinutes
                );
            }
        );

        it.each([
            EnumFeatureFlagMetadataKey.passwordMaxAttempts,
            EnumFeatureFlagMetadataKey.passwordLockDurationInMinutes,
        ])(
            'propagates FeatureFlagNotConfiguredException from the %s read',
            async failing => {
                const failure = new FeatureFlagNotConfiguredException(
                    EnumFeatureFlagKey.loginWithCredential,
                    failing
                );
                featureFlagService.getMetadataNumber.mockImplementation(
                    async (_key, metadataKey) => {
                        if (metadataKey === failing) {
                            throw failure;
                        }

                        return 5;
                    }
                );

                await expect(service.getPasswordAttemptLimit()).rejects.toBe(
                    failure
                );
            }
        );
    });

    describe('countFailedPasswordAttemptInTx', () => {
        const limit: IUserPasswordAttemptLimit = {
            maxAttempts: 5,
            lockedUntil: new Date('2026-03-01T00:15:00.000Z'),
        };
        const entryEffect: IActivityLogCreateManyEffect = {
            queue: EnumActivityLogQueue.activityLog,
            name: EnumActivityLogProcess.createMany,
            data: { rows: [] },
            priority: EnumQueuePriority.low,
            idempotencyKey: null,
        };
        const notifyEffect: INotificationNotifyEffect = {
            queue: EnumNotificationQueue.notification,
            name: EnumNotificationProcess.notify,
            data: {
                kind: EnumNotificationKind.loginLocked,
                context: {
                    userId: 'user-hollow',
                    proceedBy: 'user-hollow',
                    method: EnumNotificationLoginLockedMethod.password,
                    methodLabel: 'Label',
                    lockedUntil: '2026-03-01T00:15:00.000Z',
                    snapshot: null,
                    verificationId: null,
                },
                recipient: null,
                notificationId: null,
            },
            priority: EnumQueuePriority.high,
            idempotencyKey: null,
        };

        it('counts the failure on the given tx and adds no row below the budget', async () => {
            userRepository.incrementPasswordAttemptInTx.mockResolvedValue(
                false
            );

            await expect(
                service.countFailedPasswordAttemptInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    'user-hollow',
                    limit
                )
            ).resolves.toBe(false);
            expect(
                userRepository.incrementPasswordAttemptInTx
            ).toHaveBeenCalledWith(
                tx,
                'user-hollow',
                5,
                new Date('2026-03-01T00:15:00.000Z')
            );
            expect(outboxService.addInTx).not.toHaveBeenCalled();
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
            expect(activityLogQueue.recordEffect).not.toHaveBeenCalled();
            expect(notificationQueue.notifyEffect).not.toHaveBeenCalled();
        });

        it('adds the reach-max entry and the loginLocked effect on the given tx when the failure locked', async () => {
            userRepository.incrementPasswordAttemptInTx.mockResolvedValue(true);
            activityLogQueue.recordEffect.mockReturnValue(entryEffect);
            notificationQueue.notifyEffect.mockReturnValue(notifyEffect);
            messageService.setMessage.mockReturnValue('Label');

            await expect(
                service.countFailedPasswordAttemptInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    'user-hollow',
                    limit
                )
            ).resolves.toBe(true);
            expect(activityLogQueue.recordEffect).toHaveBeenCalledTimes(1);
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                null,
                null,
                {
                    action: EnumActivityLogAction.userMaxPasswordAttemptReached,
                    userId: 'user-hollow',
                    createdBy: 'user-hollow',
                }
            );
            expect(notificationQueue.notifyEffect).toHaveBeenCalledWith(
                EnumNotificationKind.loginLocked,
                {
                    userId: 'user-hollow',
                    proceedBy: 'user-hollow',
                    method: EnumNotificationLoginLockedMethod.password,
                    methodLabel: 'Label',
                    lockedUntil: '2026-03-01T00:15:00.000Z',
                }
            );
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.loginLockedMethod.password'
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                entryEffect,
                notifyEffect,
            ]);
        });

        it('propagates the failure of the counting statement unchanged', async () => {
            const failure = new Error('statement failed');
            userRepository.incrementPasswordAttemptInTx.mockRejectedValue(
                failure
            );

            await expect(
                service.countFailedPasswordAttemptInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    'user-hollow',
                    limit
                )
            ).rejects.toBe(failure);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });

    describe('prepareForgotPassword', () => {
        const lastForgot = {
            createdAt: new Date('2026-03-01T00:00:00.000Z'),
        } as Awaited<
            ReturnType<
                UserForgotPasswordRepository['findOneLatestByForgotPassword']
            >
        >;

        beforeEach(() => {
            vi.spyOn(helperStringService, 'random')
                .mockReturnValueOnce('raw-token')
                .mockReturnValueOnce('hollow');
        });

        it('reads the active user while the changePassword.forgotAllowed gate is still pending', async () => {
            const gate = buildDeferred<void>();
            featureFlagService.validateFeatureFlagMetadata.mockReturnValue(
                gate.promise
            );

            const running = service.prepareForgotPassword('hollow@example.com');

            expect(userRepository.findOneActiveByEmail).toHaveBeenCalledWith(
                'hollow@example.com'
            );

            gate.resolve();
            await running;
        });

        it('throws the flag exception when the gate rejects', async () => {
            userRepository.findOneActiveByEmail.mockResolvedValue(null);
            featureFlagService.validateFeatureFlagMetadata.mockRejectedValue(
                new Error('flag')
            );

            await expect(
                service.prepareForgotPassword('hollow@example.com')
            ).rejects.toThrow('flag');
        });

        it('returns the active user and a fresh reset payload when there is no previous request', async () => {
            userRepository.findOneActiveByEmail.mockResolvedValue(baseUser);
            userForgotPasswordRepository.findOneLatestByForgotPassword.mockResolvedValue(
                null
            );

            await expect(
                service.prepareForgotPassword('hollow@example.com')
            ).resolves.toEqual({ user: baseUser, forgot });
        });

        it('returns the payload when the previous request is past its resend window', async () => {
            userRepository.findOneActiveByEmail.mockResolvedValue(baseUser);
            userForgotPasswordRepository.findOneLatestByForgotPassword.mockResolvedValue(
                {
                    ...lastForgot,
                    createdAt: new Date('2026-02-28T00:00:00.000Z'),
                } as typeof lastForgot
            );

            await expect(
                service.prepareForgotPassword('hollow@example.com')
            ).resolves.toEqual({ user: baseUser, forgot });
        });

        it('returns null without a reset payload when no active user holds the email', async () => {
            userRepository.findOneActiveByEmail.mockResolvedValue(null);

            await expect(
                service.prepareForgotPassword('hollow@example.com')
            ).resolves.toBeNull();

            expect(
                userForgotPasswordRepository.findOneLatestByForgotPassword
            ).not.toHaveBeenCalled();
        });

        it('returns null inside the resend window', async () => {
            userRepository.findOneActiveByEmail.mockResolvedValue(baseUser);
            userForgotPasswordRepository.findOneLatestByForgotPassword.mockResolvedValue(
                lastForgot
            );

            await expect(
                service.prepareForgotPassword('hollow@example.com')
            ).resolves.toBeNull();

            expect(helperStringService.random).not.toHaveBeenCalled();
        });
    });

    describe('createForgotPasswordInTx', () => {
        const forgotEffect: INotificationNotifyEffect = {
            queue: EnumNotificationQueue.notification,
            name: EnumNotificationProcess.notify,
            data: {
                kind: EnumNotificationKind.forgotPassword,
                context: {
                    userId: 'user-hollow',
                    proceedBy: 'user-hollow',
                    snapshot: null,
                    verificationId: null,
                },
                recipient: null,
                notificationId: null,
            },
            priority: EnumQueuePriority.medium,
            idempotencyKey: 'forgotPassword-FGT-hollow',
        };

        const forgotEntry = buildActivityLogCreateManyEffect('activityLog');

        beforeEach(() => {
            notificationQueue.notifyEffect.mockReturnValue(forgotEffect);
            activityLogQueue.recordEffect.mockReturnValue(forgotEntry);
        });

        it('replaces the unused requests and adds the forgotPassword effect and entry on the given tx', async () => {
            await service.createForgotPasswordInTx(
                tx,
                requestContext,
                apiKeyContext,
                'user-hollow',
                'hollow@example.com',
                forgot
            );

            expect(
                userForgotPasswordRepository.createReplacingUnusedInTx
            ).toHaveBeenCalledWith(
                tx,
                'user-hollow',
                'hollow@example.com',
                forgot
            );
            expect(notificationQueue.notifyEffect).toHaveBeenCalledWith(
                EnumNotificationKind.forgotPassword,
                {
                    userId: 'user-hollow',
                    proceedBy: 'user-hollow',
                    link: 'https://example.com/forgot-password?token=raw-token',
                    reference: 'FGT-hollow',
                    expiredAt: '2026-03-01T00:15:00.000Z',
                    expiredInMinutes: 15,
                }
            );
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                null,
                null,
                {
                    action: EnumActivityLogAction.userPasswordResetRequested,
                    userId: 'user-hollow',
                    createdBy: 'user-hollow',
                }
            );
            expect(outboxService.addManyInTx).toHaveBeenCalledWith(tx, [
                forgotEntry,
                forgotEffect,
            ]);
            expect(
                userForgotPasswordRepository.createReplacingUnusedInTx
            ).toHaveBeenCalledBefore(outboxService.addManyInTx);
        });

        it('adds no effect when the replace rejects', async () => {
            const cause = new Error('write');
            userForgotPasswordRepository.createReplacingUnusedInTx.mockRejectedValue(
                cause
            );

            await expect(
                service.createForgotPasswordInTx(
                    tx,
                    requestContext,
                    apiKeyContext,
                    'user-hollow',
                    'hollow@example.com',
                    forgot
                )
            ).rejects.toBe(cause);
            expect(outboxService.addManyInTx).not.toHaveBeenCalled();
        });
    });

    describe('getOneActiveReset', () => {
        const reset = {
            id: 'forgot-hollow',
            userId: 'user-hollow',
            user: {
                id: baseUser.id,
                email: baseUser.email,
                username: baseUser.username,
                name: baseUser.name,
            },
        } as IUserForgotPassword;

        it('reads the active reset while the changePassword.forgotAllowed gate is still pending', async () => {
            const gate = buildDeferred<void>();
            userForgotPasswordRepository.findOneActiveByForgotPasswordToken.mockResolvedValue(
                reset
            );
            featureFlagService.validateFeatureFlagMetadata.mockReturnValue(
                gate.promise
            );

            const running = service.getOneActiveReset('raw-token');

            expect(
                userForgotPasswordRepository.findOneActiveByForgotPasswordToken
            ).toHaveBeenCalled();

            gate.resolve();
            await running;
        });

        it('throws the flag exception when the gate rejects', async () => {
            userForgotPasswordRepository.findOneActiveByForgotPasswordToken.mockResolvedValue(
                reset
            );
            featureFlagService.validateFeatureFlagMetadata.mockRejectedValue(
                new Error('flag')
            );

            await expect(
                service.getOneActiveReset('raw-token')
            ).rejects.toThrow('flag');
        });

        it('hashes the token and returns the active request', async () => {
            userForgotPasswordRepository.findOneActiveByForgotPasswordToken.mockResolvedValue(
                reset
            );

            await expect(service.getOneActiveReset('raw-token')).resolves.toBe(
                reset
            );

            expect(
                userForgotPasswordRepository.findOneActiveByForgotPasswordToken
            ).toHaveBeenCalledWith(
                '34d328009b123fbbb0dc93f18b3e6de1ecf7b1a5783c33dff7ffe1926f09e943'
            );
        });

        it('throws UserTokenInvalidException when no active request matches', async () => {
            userForgotPasswordRepository.findOneActiveByForgotPasswordToken.mockResolvedValue(
                null
            );

            await expect(
                service.getOneActiveReset('raw-token')
            ).rejects.toMatchObject({
                module: 'user',
                statusCode: EnumUserStatusCodeError.tokenInvalid,
            });
        });
    });

    describe('markResetUsedInTx', () => {
        const forgotPassword: ForgotPassword = {
            id: 'forgot-hollow',
            userId: 'user-hollow',
            to: 'hollow@example.com',
            token: 'hashed-token',
            expiredAt: new Date('2026-03-01T00:15:00.000Z'),
            resetAt: usedAt,
            isUsed: true,
            reference: 'FGT-hollow',
            createdAt: new Date('2026-03-01T00:00:00.000Z'),
            createdBy: null,
            updatedAt: usedAt,
            updatedBy: 'user-hollow',
        };

        it('marks the request used on the given transaction and returns its row', async () => {
            userForgotPasswordRepository.markUsedInTx.mockResolvedValue(
                forgotPassword
            );

            await expect(
                service.markResetUsedInTx(
                    tx,
                    'forgot-hollow',
                    usedAt,
                    'user-hollow'
                )
            ).resolves.toBe(forgotPassword);

            expect(
                userForgotPasswordRepository.markUsedInTx
            ).toHaveBeenCalledWith(tx, 'forgot-hollow', usedAt, 'user-hollow');
        });

        it('passes the UserTokenInvalidException the repository rejected through untouched', async () => {
            const rejected = new UserTokenInvalidException();
            userForgotPasswordRepository.markUsedInTx.mockRejectedValue(
                rejected
            );

            await expect(
                service.markResetUsedInTx(
                    tx,
                    'forgot-hollow',
                    usedAt,
                    'user-hollow'
                )
            ).rejects.toBe(rejected);
        });
    });

    describe('replaceInTx', () => {
        it('writes the password and marks the unused resets used on the given transaction', async () => {
            const password: IAuthPassword = {
                passwordHash: 'hashed',
                passwordExpired: null,
                passwordCreated: now,
                passwordPeriodExpired: new Date('2026-05-30T00:00:00.000Z'),
            };
            userService.updatePasswordInTx.mockResolvedValue(baseUser);

            await expect(
                service.replaceInTx(tx, 'user-hollow', password, 'user-admin')
            ).resolves.toBe(baseUser);

            expect(userService.updatePasswordInTx).toHaveBeenCalledWith(
                tx,
                'user-hollow',
                password,
                'user-admin'
            );
            expect(
                userForgotPasswordRepository.markUnusedUsedByUserInTx
            ).toHaveBeenCalledWith(tx, 'user-hollow', 'user-admin');
        });
    });

    describe('purgeExpiredForgotPasswords', () => {
        it('deletes the reset rows expired before now minus the retention and returns the count', async () => {
            const threshold = new Date('2025-12-01T00:00:00.000Z');
            userForgotPasswordRepository.deleteExpiredBefore.mockResolvedValue(
                2
            );

            await expect(service.purgeExpiredForgotPasswords()).resolves.toBe(
                2
            );

            expect(
                userForgotPasswordRepository.deleteExpiredBefore
            ).toHaveBeenCalledWith(threshold);
        });
    });

    describe('hasPassword', () => {
        it('returns true when the user holds a password hash', () => {
            expect(
                service['hasPassword']({ ...baseUser, password: 'hash' })
            ).toBe(true);
        });

        it('returns false when the user has no password', () => {
            expect(
                service['hasPassword']({ ...baseUser, password: null })
            ).toBe(false);
        });
    });

    describe('createReference', () => {
        it('builds a prefixed random reference', () => {
            const random = vi
                .spyOn(helperStringService, 'random')
                .mockReturnValue('random-ref');

            expect(service['createReference']()).toBe('FGT-random-ref');
            expect(random).toHaveBeenCalledWith(8);
        });
    });

    describe('createToken', () => {
        it('builds a random token of the configured length', () => {
            const random = vi
                .spyOn(helperStringService, 'random')
                .mockReturnValue('random-token');

            expect(service['createToken']()).toBe('random-token');
            expect(random).toHaveBeenCalledWith(32);
        });
    });

    describe('createExpiredAt', () => {
        it('forwards now by the configured expiry', () => {
            expect(service['createExpiredAt']()).toEqual(
                new Date(now.getTime() + 15 * 60 * 1000)
            );
        });
    });

    describe('createForgot', () => {
        it('builds the reset link, hashed token, reference, and windows', () => {
            vi.spyOn(helperStringService, 'random')
                .mockReturnValueOnce('raw-token')
                .mockReturnValueOnce('random-ref');

            expect(service['createForgot']()).toEqual({
                reference: 'FGT-random-ref',
                expiredAt: new Date(now.getTime() + 15 * 60 * 1000),
                token: 'raw-token',
                hashedToken:
                    '34d328009b123fbbb0dc93f18b3e6de1ecf7b1a5783c33dff7ffe1926f09e943',
                expiredInMinutes: 15,
                resendInMinutes: 5,
                link: 'https://example.com/forgot-password?token=raw-token',
            });
        });
    });
});
