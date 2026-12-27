import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumQueuePriority } from '@common/queue/enums/queue.enum';
import {
    EnumTermPolicyType,
    EnumUserReauthenticationAction,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import {
    EnumNotificationChangeMfaAction,
    EnumNotificationKind,
    EnumNotificationLoginLockedMethod,
    EnumNotificationProcess,
    EnumNotificationProcessResultStatus,
    EnumNotificationQueue,
} from '@modules/notification/enums/notification.enum';
import { NotificationQueue } from '@modules/notification/queues/notification.queue';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { buildUnsealedNotificationPayload } from '@test/unit/helpers/test.unit.notification-push.helper';
import type { INotificationWorkspaceInviteContext } from '@modules/notification/interfaces/notification.interface';

describe('NotificationQueue', () => {
    const bullQueue: MockProxy<Queue> = mock<Queue>();
    let queue: NotificationQueue;

    const inviteContext: INotificationWorkspaceInviteContext = {
        userId: 'user-id',
        proceedBy: 'actor-id',
        workspaceId: 'workspace-id',
        workspaceName: 'Acme',
        inviterName: 'Alice',
        reference: 'WI-ref',
        workspaceMemberRole: EnumWorkspaceMemberRole.member,
        expiredAt: 'Mon, 08 Jan 2024 00:00:00 +0000',
        inviteAcceptLink: 'https://app.test/invite/token',
    };

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        ...TestUnitKitConfigValues,
                        'notification.idempotencyKey.userPattern':
                            '{process}-{userId}',
                        'notification.idempotencyKey.referencePattern':
                            '{process}-{reference}',
                        'notification.idempotencyKey.joinRequestPattern':
                            '{process}-{joinRequestId}-{userId}',
                        'notification.idempotencyKey.userTermPolicyPattern':
                            '{process}-{userId}-{termPolicyId}',
                        'notification.idempotencyKey.userDayPattern':
                            '{process}-{userId}-{day}',
                    }),
                },
                NotificationUtil,
                NotificationQueue,
                {
                    provide: getQueueToken(EnumNotificationQueue.notification),
                    useValue: bullQueue,
                },
            ],
        }).compile();
        queue = module.get(NotificationQueue);
    });

    describe('notifyEffect', () => {
        it('seals a context that carries a null snapshot and a null verificationId for a kind with neither', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.changePassword,
                {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                }
            );

            expect(result.data.context).toEqual({
                userId: 'user-id',
                proceedBy: 'user-id',
                snapshot: null,
                verificationId: null,
            });
        });

        it('seals the snapshot and a null verificationId for a snapshot kind', () => {
            const snapshot = {
                username: 'name',
                encryptedEmail: 'encrypted-email',
                encryptedTokens: ['encrypted-token'],
            };

            const result = queue.notifyEffect(
                EnumNotificationKind.resetPassword,
                {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    snapshot,
                }
            );

            expect(result.data.context).toEqual({
                userId: 'user-id',
                proceedBy: 'user-id',
                snapshot,
                verificationId: null,
            });
        });

        it('returns no idempotency key for a kind that may repeat', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.changePassword,
                {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                }
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.changePassword,
                    context: {
                        userId: 'user-id',
                        proceedBy: 'user-id',
                        snapshot: null,
                        verificationId: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: null,
            });
        });

        it('returns the reauthentication code effect with the code sealed against the recipient and no idempotency key', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.reauthenticationOtp,
                {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    verificationId: 'verification-id',
                    otp: '482913',
                    action: EnumUserReauthenticationAction.deleteSelf,
                    expiresInMinutes: 5,
                }
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.reauthenticationOtp,
                    context: {
                        userId: 'user-id',
                        proceedBy: 'user-id',
                        verificationId: 'verification-id',
                        encryptedOtp: expect.any(String),
                        action: EnumUserReauthenticationAction.deleteSelf,
                        expiresInMinutes: 5,
                        snapshot: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.high,
                idempotencyKey: null,
            });
            expect(
                buildUnsealedNotificationPayload(
                    String(result.data.context.encryptedOtp),
                    'user-id'
                )
            ).toBe('482913');
        });

        it('returns the change MFA effect with the context and no idempotency key', () => {
            const context = {
                userId: 'user-id',
                proceedBy: 'user-id',
                action: EnumNotificationChangeMfaAction.totpEnabled,
                actionLabel: 'an authenticator app was turned on',
            };

            const result = queue.notifyEffect(
                EnumNotificationKind.changeMfa,
                context
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.changeMfa,
                    context: {
                        ...context,
                        snapshot: null,
                        verificationId: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: null,
            });
        });

        it('returns the login locked effect with the context and no idempotency key', () => {
            const context = {
                userId: 'user-id',
                proceedBy: 'user-id',
                method: EnumNotificationLoginLockedMethod.password,
                methodLabel: 'Password',
                lockedUntil: '2026-01-01T00:15:00.000Z',
            };

            const result = queue.notifyEffect(
                EnumNotificationKind.loginLocked,
                context
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.loginLocked,
                    context: {
                        ...context,
                        snapshot: null,
                        verificationId: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: null,
            });
        });

        it('returns the existing-account sign-up effect keyed by the kind, the user, and the day', () => {
            const context = {
                userId: 'user-id',
                proceedBy: 'user-id',
                day: '2026-01-01',
            };

            const result = queue.notifyEffect(
                EnumNotificationKind.existingAccountSignUp,
                context
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.existingAccountSignUp,
                    context: {
                        ...context,
                        snapshot: null,
                        verificationId: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: 'existingAccountSignUp-user-id-2026-01-01',
            });
        });

        it('keys the existing-account sign-up effect the same within a day and apart on the next day and for another user', () => {
            const context = {
                userId: 'user-id',
                proceedBy: 'user-id',
                day: '2026-01-01',
            };

            const first = queue.notifyEffect(
                EnumNotificationKind.existingAccountSignUp,
                context
            );
            const sameDay = queue.notifyEffect(
                EnumNotificationKind.existingAccountSignUp,
                context
            );
            const nextDay = queue.notifyEffect(
                EnumNotificationKind.existingAccountSignUp,
                { ...context, day: '2026-01-02' }
            );
            const otherUser = queue.notifyEffect(
                EnumNotificationKind.existingAccountSignUp,
                { ...context, userId: 'other-id', proceedBy: 'other-id' }
            );

            expect(sameDay.idempotencyKey).toBe(first.idempotencyKey);
            expect(nextDay.idempotencyKey).toBe(
                'existingAccountSignUp-user-id-2026-01-02'
            );
            expect(otherUser.idempotencyKey).toBe(
                'existingAccountSignUp-other-id-2026-01-01'
            );
        });

        it('returns the notify effect with the link sealed against the recipient and the reference key', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.workspaceInvite,
                inviteContext
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.workspaceInvite,
                    context: {
                        userId: 'user-id',
                        proceedBy: 'actor-id',
                        workspaceId: 'workspace-id',
                        workspaceName: 'Acme',
                        inviterName: 'Alice',
                        reference: 'WI-ref',
                        workspaceMemberRole: EnumWorkspaceMemberRole.member,
                        expiredAt: 'Mon, 08 Jan 2024 00:00:00 +0000',
                        encryptedInviteAcceptLink: expect.any(String),
                        snapshot: null,
                        verificationId: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: 'workspaceInvite-WI-ref',
            });
            expect(
                buildUnsealedNotificationPayload(
                    String(result.data.context.encryptedInviteAcceptLink),
                    'user-id'
                )
            ).toBe('https://app.test/invite/token');
        });

        it('returns the verificationMobileNumber effect with the code sealed against the recipient and the reference key', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.verificationMobileNumber,
                {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    verificationId: 'verification-id',
                    otp: '482913',
                    reference: 'VRF-abc',
                    expiresInMinutes: 5,
                }
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.verificationMobileNumber,
                    context: {
                        userId: 'user-id',
                        proceedBy: 'user-id',
                        verificationId: 'verification-id',
                        encryptedOtp: expect.any(String),
                        reference: 'VRF-abc',
                        expiresInMinutes: 5,
                        snapshot: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: 'verificationMobileNumber-VRF-abc',
            });
            expect(
                buildUnsealedNotificationPayload(
                    String(result.data.context.encryptedOtp),
                    'user-id'
                )
            ).toBe('482913');
        });

        it('returns the verifiedMobileNumber effect with the number sealed against the recipient and no plain number', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.verifiedMobileNumber,
                {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    reference: 'VRF-abc',
                    mobileNumber: '+6281234567890',
                }
            );

            expect(result.data.context).toEqual({
                userId: 'user-id',
                proceedBy: 'user-id',
                verificationId: null,
                encryptedMobileNumber: expect.any(String),
                reference: 'VRF-abc',
                snapshot: null,
            });
            expect(result.data.context).not.toHaveProperty('mobileNumber');
            expect(
                buildUnsealedNotificationPayload(
                    String(result.data.context.encryptedMobileNumber),
                    'user-id'
                )
            ).toBe('+6281234567890');
        });

        it('returns the processResult effect keyed by the reference with the link sealed against the recipient and the rest plain', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.processResult,
                {
                    userId: 'admin-id',
                    proceedBy: 'admin-id',
                    reference: 'outbox-id',
                    status: EnumNotificationProcessResultStatus.success,
                    title: 'User export ready',
                    description: '12 users were exported.',
                    link: 'https://s3.test/export.csv?sig=abc',
                    linkExpiredAt: '2026-01-02T00:00:00.000Z',
                }
            );

            expect(result).toEqual({
                queue: EnumNotificationQueue.notification,
                name: EnumNotificationProcess.notify,
                data: {
                    kind: EnumNotificationKind.processResult,
                    context: {
                        userId: 'admin-id',
                        proceedBy: 'admin-id',
                        reference: 'outbox-id',
                        status: 'success',
                        title: 'User export ready',
                        description: '12 users were exported.',
                        encryptedLink: expect.any(String),
                        linkExpiredAt: '2026-01-02T00:00:00.000Z',
                        snapshot: null,
                        verificationId: null,
                    },
                    recipient: null,
                    notificationId: null,
                },
                priority: EnumQueuePriority.medium,
                idempotencyKey: 'processResult-outbox-id',
            });
            expect(result.data.context).not.toHaveProperty('link');
            expect(
                buildUnsealedNotificationPayload(
                    String(result.data.context.encryptedLink),
                    'admin-id'
                )
            ).toBe('https://s3.test/export.csv?sig=abc');
        });

        it('returns the processResult effect with an empty link kept null and not encrypted', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.processResult,
                {
                    userId: 'admin-id',
                    proceedBy: 'admin-id',
                    reference: 'outbox-id',
                    status: EnumNotificationProcessResultStatus.error,
                    title: 'User import failed',
                    description: 'No user was created.',
                    link: null,
                    linkExpiredAt: null,
                }
            );

            expect(result.data.context).toMatchObject({
                encryptedLink: null,
                linkExpiredAt: null,
            });
            expect(result.data.context).not.toHaveProperty('link');
        });

        it('leaves a non-string context field out of the idempotency key values', () => {
            const result = queue.notifyEffect(
                EnumNotificationKind.userAcceptTermPolicy,
                {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    termPolicyId: 'term-policy-id',
                    type: EnumTermPolicyType.privacy,
                    version: 3,
                }
            );

            expect(result.idempotencyKey).toBe(
                'userAcceptTermPolicy-user-id-term-policy-id'
            );
        });
    });
});
