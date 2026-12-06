import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { MessageService } from '@common/message/services/message.service';
import {
    EnumNotificationChannel,
    EnumNotificationType,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumUserStatus,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import type {
    NotificationUserSetting,
    User,
} from '@generated/prisma-client/client';
import { DeviceService } from '@modules/device/services/device.service';
import { EnumNotificationKind } from '@modules/notification/enums/notification.enum';
import type {
    INotificationNotifyPayload,
    INotificationRecipientRecord,
    INotificationSnapshot,
} from '@modules/notification/interfaces/notification.interface';
import { NotificationService } from '@modules/notification/services/notification.service';
import { NotificationProcessUseCase } from '@modules/notification/use-cases/notification.process.use-case';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { DatabaseService } from '@common/database/services/database.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { UserMobileNumberService } from '@modules/user/services/user.mobile-number.service';
import { UserService } from '@modules/user/services/user.service';
import { UserVerificationService } from '@modules/user/services/user.verification.service';

describe('NotificationProcessUseCase', () => {
    const userService: MockProxy<UserService> = mock<UserService>();
    const userVerificationService: MockProxy<UserVerificationService> =
        mock<UserVerificationService>();
    const userMobileNumberService: MockProxy<UserMobileNumberService> =
        mock<UserMobileNumberService>();
    const deviceService: MockProxy<DeviceService> = mock<DeviceService>();
    const notificationService: MockProxy<NotificationService> =
        mock<NotificationService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const messageService: MockProxy<MessageService> = mock<MessageService>();
    const tx: IDatabaseTransactionClient = mock<IDatabaseTransactionClient>();
    let useCase: NotificationProcessUseCase;
    let databaseUtil: DatabaseUtil;

    const data: INotificationNotifyPayload = {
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
            encryptedLink: 'encrypted-link',
            snapshot: null,
            verificationId: null,
        },
        recipient: null,
        notificationId: null,
    };

    const recipient: INotificationRecipientRecord = {
        userId: 'user-id',
        username: 'invitee',
        encryptedEmail: 'encrypted-email',
        encryptedTokens: ['encrypted-token'],
        encryptedMobileNumber: null,
        channels: [
            EnumNotificationChannel.email,
            EnumNotificationChannel.push,
            EnumNotificationChannel.silent,
            EnumNotificationChannel.inApp,
        ],
    };

    const user: User = {
        id: 'user-id',
        name: null,
        username: 'invitee',
        isVerified: true,
        verifiedAt: null,
        email: 'invitee@example.com',
        roleId: 'role-id',
        password: null,
        passwordExpired: null,
        passwordCreated: null,
        passwordAttempt: 0,
        passwordLockedUntil: null,
        signUpAt: new Date('2024-01-01T00:00:00.000Z'),
        signUpFrom: EnumUserSignUpFrom.website,
        signUpWith: EnumUserSignUpWith.credential,
        status: EnumUserStatus.active,
        gender: null,
        countryId: 'country-id',
        lastLoginAt: null,
        lastIpAddress: null,
        lastLoginFrom: null,
        lastLoginWith: null,
        lastWorkspaceId: null,
        lastWorkspaceChangedAt: null,
        photo: null,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
    };

    const setting: NotificationUserSetting = {
        id: 'setting-id',
        userId: 'user-id',
        channel: EnumNotificationChannel.push,
        type: EnumNotificationType.userActivity,
        isActive: true,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: 'user-id',
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedBy: null,
    };

    beforeEach(async () => {
        messageService.setMessage.mockImplementation((path: string) => path);
        databaseService.withTransaction.mockImplementation(async fn => fn(tx));
        const module = await Test.createTestingModule({
            providers: [
                NotificationProcessUseCase,
                { provide: UserService, useValue: userService },
                {
                    provide: UserMobileNumberService,
                    useValue: userMobileNumberService,
                },
                {
                    provide: UserVerificationService,
                    useValue: userVerificationService,
                },
                { provide: DeviceService, useValue: deviceService },
                { provide: NotificationService, useValue: notificationService },
                NotificationUtil,
                { provide: DatabaseService, useValue: databaseService },
                { provide: OutboxService, useValue: outboxService },
                { provide: MessageService, useValue: messageService },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
            ],
        }).compile();
        useCase = module.get(NotificationProcessUseCase);
        databaseUtil = module.get(DatabaseUtil);
    });

    describe('execute', () => {
        it('resolves and records the recipient and the notification id, then creates the notification on one tx', async () => {
            userService.getOneActive.mockResolvedValue(user);
            notificationService.getListUserSetting.mockResolvedValue([setting]);
            deviceService.getNotificationTokens.mockResolvedValue(['token']);
            notificationService.toRecipientRecord.mockReturnValue(recipient);
            vi.spyOn(databaseUtil, 'createId').mockReturnValue(
                'notification-id'
            );

            const result = await useCase.execute('outbox-id', data);

            expect(userService.getOneActive).toHaveBeenCalledWith('user-id');
            expect(notificationService.getListUserSetting).toHaveBeenCalledWith(
                'user-id'
            );
            expect(deviceService.getNotificationTokens).toHaveBeenCalledWith(
                'user-id'
            );
            expect(notificationService.toRecipientRecord).toHaveBeenCalledWith(
                user,
                ['token'],
                null,
                recipient.channels
            );
            expect(
                userVerificationService.getOneActiveMobileRecipient
            ).not.toHaveBeenCalled();
            expect(outboxService.replaceData).toHaveBeenCalledWith(
                'outbox-id',
                {
                    ...data,
                    recipient,
                    notificationId: 'notification-id',
                }
            );
            expect(notificationService.createInTx).toHaveBeenCalledWith(
                tx,
                'notification-id',
                EnumNotificationKind.workspaceInvite,
                data.context,
                recipient,
                true
            );
            expect(result).toEqual({
                message: 'notification.queue.notify',
            });
        });

        describe('a kind whose channels hold sms', () => {
            const smsData: INotificationNotifyPayload = {
                kind: EnumNotificationKind.verificationMobileNumber,
                context: {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    verificationId: 'verification-id',
                    reference: 'VRF-abc',
                    expiredInMinutes: 5,
                    encryptedOtp: 'encrypted-otp',
                    snapshot: null,
                },
                recipient: null,
                notificationId: null,
            };
            const smsChannels = [
                EnumNotificationChannel.sms,
                EnumNotificationChannel.silent,
                EnumNotificationChannel.inApp,
            ];

            beforeEach(() => {
                userService.getOneActive.mockResolvedValue(user);
                notificationService.getListUserSetting.mockResolvedValue([]);
                deviceService.getNotificationTokens.mockResolvedValue([]);
                vi.spyOn(databaseUtil, 'createId').mockReturnValue(
                    'notification-id'
                );
            });

            it('reads the number from the verification row and passes it into the recipient', async () => {
                userVerificationService.getOneActiveMobileRecipient.mockResolvedValue(
                    '+6281234567890'
                );
                const smsRecipient: INotificationRecipientRecord = {
                    ...recipient,
                    encryptedMobileNumber: 'encrypted-number',
                    channels: smsChannels,
                };
                notificationService.toRecipientRecord.mockReturnValue(
                    smsRecipient
                );

                await useCase.execute('outbox-id', smsData);

                expect(
                    userVerificationService.getOneActiveMobileRecipient
                ).toHaveBeenCalledWith('verification-id');
                expect(
                    notificationService.toRecipientRecord
                ).toHaveBeenCalledWith(user, [], '+6281234567890', smsChannels);
                expect(outboxService.replaceData).toHaveBeenCalledWith(
                    'outbox-id',
                    {
                        ...smsData,
                        recipient: smsRecipient,
                        notificationId: 'notification-id',
                    }
                );
                expect(notificationService.createInTx).toHaveBeenCalledWith(
                    tx,
                    'notification-id',
                    EnumNotificationKind.verificationMobileNumber,
                    smsData.context,
                    smsRecipient,
                    true
                );
            });

            it('passes no number when the row is used or expired', async () => {
                userVerificationService.getOneActiveMobileRecipient.mockResolvedValue(
                    null
                );

                await useCase.execute('outbox-id', smsData);

                expect(
                    notificationService.toRecipientRecord
                ).toHaveBeenCalledWith(user, [], null, smsChannels);
                expect(
                    userMobileNumberService.getPrimaryDialableByUser
                ).not.toHaveBeenCalled();
            });

            it('reads the primary number of a context with no verificationId, never the verification row', async () => {
                userMobileNumberService.getPrimaryDialableByUser.mockResolvedValue(
                    '+6281234567890'
                );

                await useCase.execute('outbox-id', {
                    ...smsData,
                    context: { ...smsData.context, verificationId: null },
                });

                expect(
                    userVerificationService.getOneActiveMobileRecipient
                ).not.toHaveBeenCalled();
                expect(
                    userMobileNumberService.getPrimaryDialableByUser
                ).toHaveBeenCalledWith('user-id');
                expect(
                    notificationService.toRecipientRecord
                ).toHaveBeenCalledWith(user, [], '+6281234567890', smsChannels);
            });

            it('reads no number on a later attempt', async () => {
                await useCase.execute('outbox-id', {
                    ...smsData,
                    recipient,
                    notificationId: 'notification-id',
                });

                expect(
                    userVerificationService.getOneActiveMobileRecipient
                ).not.toHaveBeenCalled();
                expect(
                    userMobileNumberService.getPrimaryDialableByUser
                ).not.toHaveBeenCalled();
            });
        });

        describe('a security alert kind', () => {
            const alertData: INotificationNotifyPayload = {
                kind: EnumNotificationKind.newDeviceLogin,
                context: {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    loginFrom: 'web',
                    loginWith: 'credential',
                    device: 'phone',
                    city: 'Jakarta',
                    loginAt: '2024-01-01T00:00:00.000Z',
                    browser: 'Chrome',
                    deviceDetail: 'Pixel',
                    snapshot: null,
                    verificationId: null,
                } as unknown as INotificationNotifyPayload['context'],
                recipient: null,
                notificationId: null,
            };
            const alertChannels = [
                EnumNotificationChannel.email,
                EnumNotificationChannel.push,
                EnumNotificationChannel.sms,
                EnumNotificationChannel.silent,
                EnumNotificationChannel.inApp,
            ];

            beforeEach(() => {
                userService.getOneActive.mockResolvedValue(user);
                notificationService.getListUserSetting.mockResolvedValue([]);
                deviceService.getNotificationTokens.mockResolvedValue([]);
                vi.spyOn(databaseUtil, 'createId').mockReturnValue(
                    'notification-id'
                );
            });

            it('records an sms recipient carrying the primary number', async () => {
                userMobileNumberService.getPrimaryDialableByUser.mockResolvedValue(
                    '+6281234567890'
                );
                const smsRecipient: INotificationRecipientRecord = {
                    ...recipient,
                    encryptedMobileNumber: 'encrypted-number',
                    channels: alertChannels,
                };
                notificationService.toRecipientRecord.mockReturnValue(
                    smsRecipient
                );

                await useCase.execute('outbox-id', alertData);

                expect(
                    userMobileNumberService.getPrimaryDialableByUser
                ).toHaveBeenCalledWith('user-id');
                expect(
                    userVerificationService.getOneActiveMobileRecipient
                ).not.toHaveBeenCalled();
                expect(
                    notificationService.toRecipientRecord
                ).toHaveBeenCalledWith(
                    user,
                    [],
                    '+6281234567890',
                    alertChannels
                );
                expect(outboxService.replaceData).toHaveBeenCalledWith(
                    'outbox-id',
                    {
                        ...alertData,
                        recipient: smsRecipient,
                        notificationId: 'notification-id',
                    }
                );
            });

            it('records no number when the user has no primary', async () => {
                userMobileNumberService.getPrimaryDialableByUser.mockResolvedValue(
                    null
                );

                await useCase.execute('outbox-id', alertData);

                expect(
                    notificationService.toRecipientRecord
                ).toHaveBeenCalledWith(user, [], null, alertChannels);
            });

            it('takes the recipient from the snapshot without resolving a number', async () => {
                const snapshot: INotificationSnapshot = {
                    username: 'invitee',
                    encryptedEmail: 'encrypted-email',
                    encryptedTokens: ['encrypted-token'],
                    encryptedMobileNumber: 'encrypted-number',
                };
                notificationService.toSnapshotRecipientRecord.mockReturnValue({
                    ...recipient,
                    encryptedMobileNumber: 'encrypted-number',
                    channels: alertChannels,
                });

                await useCase.execute('outbox-id', {
                    ...alertData,
                    kind: EnumNotificationKind.resetMfaByAdmin,
                    context: { ...alertData.context, snapshot },
                });

                expect(
                    notificationService.toSnapshotRecipientRecord
                ).toHaveBeenCalledWith(
                    EnumNotificationKind.resetMfaByAdmin,
                    'user-id',
                    snapshot
                );
                expect(
                    userMobileNumberService.getPrimaryDialableByUser
                ).not.toHaveBeenCalled();
                expect(
                    userVerificationService.getOneActiveMobileRecipient
                ).not.toHaveBeenCalled();
            });
        });

        it('builds the recipient from a snapshot with no resolve, records it, and creates the notification on one tx', async () => {
            const snapshot: INotificationSnapshot = {
                username: 'invitee',
                encryptedEmail: 'encrypted-email',
                encryptedTokens: ['encrypted-token'],
                encryptedMobileNumber: null,
            };
            const snapshotData: INotificationNotifyPayload = {
                kind: EnumNotificationKind.resetPassword,
                context: {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    snapshot,
                    verificationId: null,
                },
                recipient: null,
                notificationId: null,
            };
            notificationService.toSnapshotRecipientRecord.mockReturnValue(
                recipient
            );
            vi.spyOn(databaseUtil, 'createId').mockReturnValue(
                'notification-id'
            );

            const result = await useCase.execute('outbox-id', snapshotData);

            expect(
                notificationService.toSnapshotRecipientRecord
            ).toHaveBeenCalledWith(
                EnumNotificationKind.resetPassword,
                'user-id',
                snapshot
            );
            expect(
                userMobileNumberService.getPrimaryDialableByUser
            ).not.toHaveBeenCalled();
            expect(userService.getOneActive).not.toHaveBeenCalled();
            expect(deviceService.getNotificationTokens).not.toHaveBeenCalled();
            expect(
                notificationService.getListUserSetting
            ).not.toHaveBeenCalled();
            expect(outboxService.replaceData).toHaveBeenCalledWith(
                'outbox-id',
                {
                    ...snapshotData,
                    recipient,
                    notificationId: 'notification-id',
                }
            );
            expect(notificationService.createInTx).toHaveBeenCalledWith(
                tx,
                'notification-id',
                EnumNotificationKind.resetPassword,
                snapshotData.context,
                recipient,
                true
            );
            expect(result).toEqual({
                message: 'notification.queue.notify',
            });
        });

        it('reuses the recorded recipient and notification id on a later attempt', async () => {
            const createId = vi.spyOn(databaseUtil, 'createId');
            await useCase.execute('outbox-id', {
                ...data,
                recipient,
                notificationId: 'notification-id',
            });

            expect(userService.getOneActive).not.toHaveBeenCalled();
            expect(deviceService.getNotificationTokens).not.toHaveBeenCalled();
            expect(createId).not.toHaveBeenCalled();
            expect(outboxService.replaceData).not.toHaveBeenCalled();
            expect(notificationService.createInTx).toHaveBeenCalledWith(
                tx,
                'notification-id',
                EnumNotificationKind.workspaceInvite,
                data.context,
                recipient,
                false
            );
        });

        it('passes a fresh notification when the recipient is recorded and no notification id is', async () => {
            vi.spyOn(databaseUtil, 'createId').mockReturnValue(
                'notification-id'
            );

            await useCase.execute('outbox-id', {
                ...data,
                recipient,
                notificationId: null,
            });

            expect(outboxService.replaceData).toHaveBeenCalledWith(
                'outbox-id',
                {
                    ...data,
                    recipient,
                    notificationId: 'notification-id',
                }
            );
            expect(notificationService.createInTx).toHaveBeenCalledWith(
                tx,
                'notification-id',
                EnumNotificationKind.workspaceInvite,
                data.context,
                recipient,
                true
            );
        });

        it('reuses the recorded recipient of a snapshot kind on a later attempt', async () => {
            const snapshotData: INotificationNotifyPayload = {
                kind: EnumNotificationKind.resetPassword,
                context: {
                    userId: 'user-id',
                    proceedBy: 'user-id',
                    snapshot: {
                        username: 'invitee',
                        encryptedEmail: 'encrypted-email',
                        encryptedTokens: ['encrypted-token'],
                        encryptedMobileNumber: null,
                    },
                    verificationId: null,
                },
                recipient,
                notificationId: 'notification-id',
            };

            await useCase.execute('outbox-id', snapshotData);

            expect(
                notificationService.toSnapshotRecipientRecord
            ).not.toHaveBeenCalled();
            expect(outboxService.replaceData).not.toHaveBeenCalled();
            expect(notificationService.createInTx).toHaveBeenCalledWith(
                tx,
                'notification-id',
                EnumNotificationKind.resetPassword,
                snapshotData.context,
                recipient,
                false
            );
        });

        it('completes with no row when the user is missing or inactive', async () => {
            userService.getOneActive.mockResolvedValue(null);
            notificationService.getListUserSetting.mockResolvedValue([]);
            deviceService.getNotificationTokens.mockResolvedValue([]);

            const result = await useCase.execute('outbox-id', data);

            expect(outboxService.replaceData).not.toHaveBeenCalled();
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(result).toEqual({
                message: 'notification.queue.error.noRecipient',
            });
        });

        it('completes with no row when only the silent channel is left', async () => {
            userService.getOneActive.mockResolvedValue(user);
            notificationService.getListUserSetting.mockResolvedValue([
                {
                    ...setting,
                    channel: EnumNotificationChannel.email,
                    isActive: false,
                },
                {
                    ...setting,
                    channel: EnumNotificationChannel.push,
                    isActive: false,
                },
                {
                    ...setting,
                    channel: EnumNotificationChannel.inApp,
                    isActive: false,
                },
            ]);
            deviceService.getNotificationTokens.mockResolvedValue([]);

            const result = await useCase.execute('outbox-id', data);

            expect(
                notificationService.toRecipientRecord
            ).not.toHaveBeenCalled();
            expect(outboxService.replaceData).not.toHaveBeenCalled();
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(result).toEqual({
                message: 'notification.queue.error.noChannel',
            });
        });
    });
});
