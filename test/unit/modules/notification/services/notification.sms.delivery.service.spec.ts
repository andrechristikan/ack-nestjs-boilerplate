import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumNotificationChannel } from '@generated/prisma-client/client';
import { EnumNotificationKind } from '@modules/notification/enums/notification.enum';
import { NotificationRepository } from '@modules/notification/repositories/notification.repository';
import { NotificationSmsDeliveryService } from '@modules/notification/services/notification.sms.delivery.service';
import { AwsSnsService } from '@common/aws/services/aws.sns.service';

describe('NotificationSmsDeliveryService', () => {
    const notificationRepository: MockProxy<NotificationRepository> =
        mock<NotificationRepository>();
    const awsSnsService: MockProxy<AwsSnsService> = mock<AwsSnsService>();
    let service: NotificationSmsDeliveryService;

    const stampedAt = new Date('2026-03-01T00:00:00.000Z');

    beforeAll(() => {
        vi.useFakeTimers();
        vi.setSystemTime(stampedAt);
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                NotificationSmsDeliveryService,
                {
                    provide: NotificationRepository,
                    useValue: notificationRepository,
                },
                { provide: AwsSnsService, useValue: awsSnsService },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
            ],
        }).compile();
        service = module.get(NotificationSmsDeliveryService);
    });

    describe('isInitialized', () => {
        it.each([true, false])(
            'returns the SNS initialized state %s',
            initialized => {
                awsSnsService.isInitialized.mockReturnValue(initialized);

                expect(service.isInitialized()).toBe(initialized);
            }
        );
    });

    describe('send', () => {
        it('publishes the message through SNS without logging its body or number', async () => {
            const log = vi.spyOn(Logger.prototype, 'log');

            await service.send(
                EnumNotificationKind.verificationMobileNumber,
                '+6281234567789',
                'Your code is 482913, reference VRF-abc'
            );

            expect(awsSnsService.sendSms).toHaveBeenCalledWith({
                phoneNumber: '+6281234567789',
                message: 'Your code is 482913, reference VRF-abc',
            });
            expect(log).not.toHaveBeenCalled();
        });
    });

    describe('stampProcessed', () => {
        it('stamps the sms delivery row processed now', async () => {
            await service.stampProcessed('notification-flint', 'user-flint');

            expect(
                notificationRepository.updateDeliveryProcessedAt
            ).toHaveBeenCalledWith(
                'notification-flint',
                EnumNotificationChannel.sms,
                stampedAt,
                'user-flint'
            );
        });
    });

    describe('stampSent', () => {
        it('stamps the sms delivery row sent now with no failure tokens', async () => {
            await service.stampSent('notification-flint', 'user-flint');

            expect(
                notificationRepository.updateDeliverySentAt
            ).toHaveBeenCalledWith(
                'notification-flint',
                EnumNotificationChannel.sms,
                stampedAt,
                0,
                'user-flint'
            );
        });
    });
});
