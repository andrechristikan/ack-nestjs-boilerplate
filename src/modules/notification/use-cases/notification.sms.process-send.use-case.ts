import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { MessageService } from '@common/message/services/message.service';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import {
    EnumNotificationSmsProcess,
    EnumNotificationStep,
} from '@modules/notification/enums/notification.enum';
import type { INotificationSmsSendPayload } from '@modules/notification/interfaces/notification.interface';
import { NotificationSmsDeliveryService } from '@modules/notification/services/notification.sms.delivery.service';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { UserVerificationService } from '@modules/user/services/user.verification.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class NotificationSmsProcessSendUseCase implements IAppUseCase<
    [string, INotificationSmsSendPayload],
    IQueueResponse
> {
    constructor(
        private readonly notificationSmsDeliveryService: NotificationSmsDeliveryService,
        private readonly notificationUtil: NotificationUtil,
        private readonly outboxService: OutboxService,
        private readonly messageService: MessageService,
        private readonly userVerificationService: UserVerificationService
    ) {}

    async execute(
        outboxId: string,
        payload: INotificationSmsSendPayload
    ): Promise<IQueueResponse> {
        const {
            kind,
            notificationId,
            userId,
            username,
            encryptedMobileNumber,
            context,
            completedSteps,
        } = payload;
        const isAvailable = this.notificationSmsDeliveryService.isAvailable();
        if (!isAvailable) {
            const message = this.messageService.setMessage(
                'notification.queue.sms.error.snsNotInitialized',
                { properties: { process: EnumNotificationSmsProcess.send } }
            );

            return { message };
        }

        if (!completedSteps.includes(EnumNotificationStep.sendSms)) {
            if (context.verificationId !== null) {
                const activeNumber =
                    await this.userVerificationService.getOneActiveMobileRecipient(
                        context.verificationId
                    );
                if (activeNumber === null) {
                    const message = this.messageService.setMessage(
                        'notification.queue.sms.error.verificationInactive'
                    );

                    return { message };
                }
            }

            // Sequential by design: side effects whose order is part of the contract
            await this.notificationSmsDeliveryService.stampProcessed(
                notificationId,
                context.proceedBy
            );
            const mobileNumber = this.notificationUtil.decryptPayload(
                encryptedMobileNumber,
                userId
            );
            const opened = this.notificationUtil.openContext(
                kind,
                context,
                userId
            );
            const templateData = this.notificationUtil.toTemplateData(
                kind,
                opened,
                username
            );
            const body = this.messageService.setMessage(
                `notification.sms.${kind}`,
                { properties: templateData }
            );
            await this.notificationSmsDeliveryService.send(mobileNumber, body);
            await this.outboxService.replaceData(outboxId, {
                ...payload,
                completedSteps: [EnumNotificationStep.sendSms],
            });
        }

        await this.notificationSmsDeliveryService.stampSent(
            notificationId,
            context.proceedBy
        );

        const message = this.messageService.setMessage(
            'notification.queue.sms.send',
            { properties: { process: kind } }
        );

        return { message };
    }
}
