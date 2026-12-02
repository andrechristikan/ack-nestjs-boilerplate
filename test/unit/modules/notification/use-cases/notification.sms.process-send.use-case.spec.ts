import { Test } from '@nestjs/testing';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { ConfigService } from '@nestjs/config';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { MessageService } from '@common/message/services/message.service';
import {
    EnumNotificationKind,
    EnumNotificationStep,
} from '@modules/notification/enums/notification.enum';
import type { INotificationSmsSendPayload } from '@modules/notification/interfaces/notification.interface';
import { NotificationSmsDeliveryService } from '@modules/notification/services/notification.sms.delivery.service';
import { NotificationSmsProcessSendUseCase } from '@modules/notification/use-cases/notification.sms.process-send.use-case';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { buildSealedNotificationPayload } from '@test/unit/helpers/test.unit.notification-push.helper';
import { UserVerificationService } from '@modules/user/services/user.verification.service';

describe('NotificationSmsProcessSendUseCase', () => {
    const notificationSmsDeliveryService: MockProxy<
        NotificationSmsDeliveryService & { isInitialized(): boolean }
    > = mock<NotificationSmsDeliveryService & { isInitialized(): boolean }>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const messageService: MockProxy<MessageService> = mock<MessageService>();
    const userVerificationService: MockProxy<UserVerificationService> =
        mock<UserVerificationService>();
    let useCase: NotificationSmsProcessSendUseCase;

    const data: INotificationSmsSendPayload = {
        kind: EnumNotificationKind.verificationMobileNumber,
        notificationId: 'notification-id',
        userId: 'user-id',
        username: 'invitee',
        encryptedMobileNumbers: [
            buildSealedNotificationPayload('+6281234567890', 'user-id'),
            buildSealedNotificationPayload('+15550100', 'user-id'),
        ],
        completedSteps: [],
        context: {
            userId: 'user-id',
            proceedBy: 'user-id',
            verificationId: 'verification-id',
            reference: 'VRF-abc',
            expiredInMinutes: 5,
            encryptedOtp: buildSealedNotificationPayload('482913', 'user-id'),
            snapshot: null,
        },
    };

    beforeEach(async () => {
        notificationSmsDeliveryService.isInitialized.mockReturnValue(true);
        userVerificationService.getOneActiveMobileRecipient.mockResolvedValue(
            '+6281234567890'
        );
        messageService.setMessage.mockImplementation((path: string) => path);
        const module = await Test.createTestingModule({
            providers: [
                NotificationSmsProcessSendUseCase,
                NotificationUtil,
                {
                    provide: NotificationSmsDeliveryService,
                    useValue: notificationSmsDeliveryService,
                },
                { provide: OutboxService, useValue: outboxService },
                {
                    provide: UserVerificationService,
                    useValue: userVerificationService,
                },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: MessageService, useValue: messageService },
            ],
        }).compile();
        useCase = module.get(NotificationSmsProcessSendUseCase);
    });

    describe('execute', () => {
        it('skips the verification lookup and sends a kind other than the mobile verification', async () => {
            const alert: INotificationSmsSendPayload = {
                ...data,
                kind: EnumNotificationKind.resetMfaByAdmin,
                context: {
                    userId: 'user-id',
                    proceedBy: 'admin-id',
                    verificationId: null,
                    snapshot: null,
                },
            };

            const result = await useCase.execute('outbox-id', alert);

            expect(
                userVerificationService.getOneActiveMobileRecipient
            ).not.toHaveBeenCalled();
            expect(notificationSmsDeliveryService.send).toHaveBeenCalledTimes(
                2
            );
            expect(
                notificationSmsDeliveryService.stampSent
            ).toHaveBeenCalledWith('notification-id', 'admin-id');
            expect(result).toEqual({ message: 'notification.queue.sms.send' });
        });

        it('skips the verification lookup when a mobile verification carries no verification id', async () => {
            const result = await useCase.execute('outbox-id', {
                ...data,
                context: { ...data.context, verificationId: null },
            });

            expect(
                userVerificationService.getOneActiveMobileRecipient
            ).not.toHaveBeenCalled();
            expect(notificationSmsDeliveryService.send).toHaveBeenCalledTimes(
                2
            );
            expect(result).toEqual({ message: 'notification.queue.sms.send' });
        });

        it('skips a mobile verification whose code is no longer active', async () => {
            userVerificationService.getOneActiveMobileRecipient.mockResolvedValue(
                null
            );

            const result = await useCase.execute('outbox-id', data);

            expect(
                notificationSmsDeliveryService.stampProcessed
            ).not.toHaveBeenCalled();
            expect(notificationSmsDeliveryService.send).not.toHaveBeenCalled();
            expect(result).toEqual({
                message: 'notification.queue.sms.error.verificationInactive',
            });
        });

        it('leaves the delivery unstamped while SNS is not configured', async () => {
            notificationSmsDeliveryService.isInitialized.mockReturnValue(false);

            const result = await useCase.execute('outbox-id', data);

            expect(
                notificationSmsDeliveryService.stampProcessed
            ).not.toHaveBeenCalled();
            expect(notificationSmsDeliveryService.send).not.toHaveBeenCalled();
            expect(outboxService.replaceData).not.toHaveBeenCalled();
            expect(
                notificationSmsDeliveryService.stampSent
            ).not.toHaveBeenCalled();
            expect(result).toEqual({
                message: 'notification.queue.sms.error.snsNotInitialized',
            });
        });

        it('stamps processed, sends the filled body to every number, records the step, then stamps sent', async () => {
            const callOrder: string[] = [];
            notificationSmsDeliveryService.stampProcessed.mockImplementation(
                async () => {
                    callOrder.push('processed');
                }
            );
            notificationSmsDeliveryService.send.mockImplementation(async () => {
                callOrder.push('send');
            });
            outboxService.replaceData.mockImplementation(async () => {
                callOrder.push('recorded');
            });
            notificationSmsDeliveryService.stampSent.mockImplementation(
                async () => {
                    callOrder.push('sent');
                }
            );
            messageService.setMessage.mockImplementation((path: string) =>
                path === 'notification.sms.verificationMobileNumber'
                    ? 'sms body'
                    : path
            );

            const result = await useCase.execute('outbox-id', data);

            expect(callOrder).toEqual([
                'processed',
                'send',
                'send',
                'recorded',
                'sent',
            ]);
            expect(
                notificationSmsDeliveryService.stampProcessed
            ).toHaveBeenCalledWith('notification-id', 'user-id');
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.sms.verificationMobileNumber',
                {
                    properties: {
                        username: 'invitee',
                        otp: '482913',
                        reference: 'VRF-abc',
                        expiredInMinutes: '5',
                    },
                }
            );
            expect(notificationSmsDeliveryService.send).toHaveBeenCalledTimes(
                2
            );
            expect(notificationSmsDeliveryService.send).toHaveBeenNthCalledWith(
                1,
                EnumNotificationKind.verificationMobileNumber,
                '+6281234567890',
                'sms body'
            );
            expect(notificationSmsDeliveryService.send).toHaveBeenNthCalledWith(
                2,
                EnumNotificationKind.verificationMobileNumber,
                '+15550100',
                'sms body'
            );
            expect(outboxService.replaceData).toHaveBeenCalledWith(
                'outbox-id',
                {
                    ...data,
                    completedSteps: [EnumNotificationStep.sendSms],
                }
            );
            expect(
                notificationSmsDeliveryService.stampSent
            ).toHaveBeenCalledWith('notification-id', 'user-id');
            expect(result).toEqual({
                message: 'notification.queue.sms.send',
            });
        });

        it('stamps no sent when the send fails', async () => {
            const failure = new Error('provider');
            notificationSmsDeliveryService.send.mockRejectedValue(failure);

            await expect(useCase.execute('outbox-id', data)).rejects.toBe(
                failure
            );

            expect(
                notificationSmsDeliveryService.stampSent
            ).not.toHaveBeenCalled();
            expect(outboxService.replaceData).not.toHaveBeenCalled();
        });

        it('skips processed and the send on a retry that holds sendSms, then stamps sent', async () => {
            const result = await useCase.execute('outbox-id', {
                ...data,
                completedSteps: [EnumNotificationStep.sendSms],
            });

            expect(
                notificationSmsDeliveryService.stampProcessed
            ).not.toHaveBeenCalled();
            expect(notificationSmsDeliveryService.send).not.toHaveBeenCalled();
            expect(outboxService.replaceData).not.toHaveBeenCalled();
            expect(
                notificationSmsDeliveryService.stampSent
            ).toHaveBeenCalledWith('notification-id', 'user-id');
            expect(result).toEqual({ message: 'notification.queue.sms.send' });
        });
    });
});
