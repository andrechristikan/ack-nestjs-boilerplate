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
import { EnumWorkspaceMemberRole } from '@generated/prisma-client/client';
import { EnumNotificationKind } from '@modules/notification/enums/notification.enum';
import type { INotificationEmailSendUnregisteredPayload } from '@modules/notification/interfaces/notification.interface';
import { NotificationEmailDeliveryService } from '@modules/notification/services/notification.email.delivery.service';
import { NotificationEmailProcessSendUnregisteredUseCase } from '@modules/notification/use-cases/notification.email.process-send-unregistered.use-case';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { buildSealedNotificationPayload } from '@test/unit/helpers/test.unit.notification-push.helper';

describe('NotificationEmailProcessSendUnregisteredUseCase', () => {
    const notificationEmailDeliveryService: MockProxy<NotificationEmailDeliveryService> =
        mock<NotificationEmailDeliveryService>();
    const messageService: MockProxy<MessageService> = mock<MessageService>();
    let useCase: NotificationEmailProcessSendUnregisteredUseCase;

    const data: INotificationEmailSendUnregisteredPayload = {
        encryptedEmail: buildSealedNotificationPayload(
            'invitee@example.com',
            'WI-ref'
        ),
        context: {
            workspaceId: 'workspace-id',
            workspaceName: 'Acme',
            inviterName: 'Alice',
            reference: 'WI-ref',
            workspaceMemberRole: EnumWorkspaceMemberRole.member,
            expiredAt: '2024-01-08T00:00:00.000Z',
            encryptedInviteAcceptLink: buildSealedNotificationPayload(
                'https://app.test/sign-up?invite=token',
                'WI-ref'
            ),
        },
    };

    beforeEach(async () => {
        messageService.setMessage.mockImplementation((path: string) => path);
        const module = await Test.createTestingModule({
            providers: [
                NotificationEmailProcessSendUnregisteredUseCase,
                NotificationUtil,
                {
                    provide: NotificationEmailDeliveryService,
                    useValue: notificationEmailDeliveryService,
                },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: MessageService, useValue: messageService },
            ],
        }).compile();
        useCase = module.get(NotificationEmailProcessSendUnregisteredUseCase);
    });

    describe('execute', () => {
        it('sends the invite template with the contract template data, decrypted against the reference, and stamps no delivery', async () => {
            notificationEmailDeliveryService.send.mockResolvedValue({
                messageId: 'message-1',
            });

            const result = await useCase.execute(data);

            expect(notificationEmailDeliveryService.send).toHaveBeenCalledWith(
                EnumNotificationKind.workspaceInvite,
                'invitee@example.com',
                {
                    username: 'invitee@example.com',
                    workspaceName: 'Acme',
                    inviterName: 'Alice',
                    workspaceMemberRole: EnumWorkspaceMemberRole.member,
                    inviteAcceptLink: 'https://app.test/sign-up?invite=token',
                    reference: 'WI-ref',
                    expiredAt: 'Mon, 08 Jan 2024 00:00:00 +0000',
                }
            );
            expect(
                notificationEmailDeliveryService.stampProcessed
            ).not.toHaveBeenCalled();
            expect(
                notificationEmailDeliveryService.stampSent
            ).not.toHaveBeenCalled();
            expect(result).toEqual({
                message: 'notification.queue.email.sendUnregistered',
                result: { messageId: 'message-1' },
            });
        });
    });
});
