import { HelperDateService } from '@common/helper/services/helper.date.service';
import { AwsSnsService } from '@common/aws/services/aws.sns.service';
import { EnumNotificationChannel } from '@generated/prisma-client/client';
import type { EnumNotificationKind } from '@modules/notification/enums/notification.enum';
import { NotificationRepository } from '@modules/notification/repositories/notification.repository';
import { Injectable } from '@nestjs/common';

@Injectable()
export class NotificationSmsDeliveryService {
    constructor(
        private readonly notificationRepository: NotificationRepository,
        private readonly helperDateService: HelperDateService,
        private readonly awsSnsService: AwsSnsService
    ) {}

    isInitialized(): boolean {
        return this.awsSnsService.isInitialized();
    }

    async stampProcessed(
        notificationId: string,
        proceedBy: string
    ): Promise<void> {
        const processedAt = this.helperDateService.now();
        await this.notificationRepository.updateDeliveryProcessedAt(
            notificationId,
            EnumNotificationChannel.sms,
            processedAt,
            proceedBy
        );
    }

    async stampSent(notificationId: string, proceedBy: string): Promise<void> {
        const sentAt = this.helperDateService.now();
        await this.notificationRepository.updateDeliverySentAt(
            notificationId,
            EnumNotificationChannel.sms,
            sentAt,
            0,
            proceedBy
        );
    }

    async send(
        _kind: EnumNotificationKind,
        to: string,
        body: string
    ): Promise<void> {
        await this.awsSnsService.sendSms({
            phoneNumber: to,
            message: body,
        });
    }
}
