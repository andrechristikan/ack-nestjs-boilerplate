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
import { AwsSnsService } from '@common/aws/services/aws.sns.service';
import { NotificationRepository } from '@modules/notification/repositories/notification.repository';
import { NotificationSmsDeliveryService } from '@modules/notification/services/notification.sms.delivery.service';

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

    describe('isAvailable', () => {
        it('returns true when SNS is initialized and false when it is not', () => {
            awsSnsService.isInitialized.mockReturnValueOnce(true);
            expect(service.isAvailable()).toBe(true);

            awsSnsService.isInitialized.mockReturnValueOnce(false);
            expect(service.isAvailable()).toBe(false);
        });
    });

    describe('send', () => {
        it('publishes the body to the number through SNS', async () => {
            awsSnsService.sendSms.mockResolvedValue({
                messageId: 'message-id',
            });

            await service.send('+6281234567789', 'Your code is 482913');

            expect(awsSnsService.sendSms).toHaveBeenCalledWith({
                phoneNumber: '+6281234567789',
                message: 'Your code is 482913',
            });
        });

        it('lets a provider error propagate', async () => {
            const failure = new Error('provider');
            awsSnsService.sendSms.mockRejectedValue(failure);

            await expect(service.send('+6281234567789', 'body')).rejects.toBe(
                failure
            );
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
