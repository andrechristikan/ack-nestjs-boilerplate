import { join } from 'path';
import { Test } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { AwsUnavailableException } from '@common/aws/exceptions/aws.unavailable.exception';
import { AwsSesService } from '@common/aws/services/aws.ses.service';
import { EnumNotificationKind } from '@modules/notification/enums/notification.enum';
import { NotificationTemplateService } from '@modules/notification/services/notification.template.service';
import {
    buildExpectedTemplates,
    buildTemplateNames,
} from '@test/unit/helpers/test.unit.notification-template.helper';
import type { ITestNotificationTemplateFile } from '@test/unit/helpers/test.unit.notification-template.helper';

describe('NotificationTemplateService', () => {
    const awsSesService: MockProxy<AwsSesService> = mock<AwsSesService>();
    const templateDir = join(
        import.meta.dirname,
        '../../../../../src/modules/notification/templates'
    );
    const templates: ITestNotificationTemplateFile[] = [
        {
            name: EnumNotificationKind.welcome,
            file: 'notification.welcome.template.hbs',
            subject: 'Welcome',
        },
        {
            name: EnumNotificationKind.welcomeSocial,
            file: 'notification.welcome-social.template.hbs',
            subject: 'Welcome Social',
        },
        {
            name: EnumNotificationKind.welcomeByAdmin,
            file: 'notification.welcome-by-admin.template.hbs',
            subject: 'Welcome By Admin',
        },
        {
            name: EnumNotificationKind.verificationEmail,
            file: 'notification.verification-email.template.hbs',
            subject: 'Email Verification',
        },
        {
            name: EnumNotificationKind.verifiedEmail,
            file: 'notification.verified-email.template.hbs',
            subject: 'Email Verified',
        },
        {
            name: EnumNotificationKind.verifiedMobileNumber,
            file: 'notification.verified-mobile-number.template.hbs',
            subject: 'Mobile Number Verified',
        },
        {
            name: EnumNotificationKind.changePassword,
            file: 'notification.change-password.template.hbs',
            subject: 'Change Password',
        },
        {
            name: EnumNotificationKind.temporaryPasswordByAdmin,
            file: 'notification.temporary-password-by-admin.template.hbs',
            subject: 'Temporary Password By Admin',
        },
        {
            name: EnumNotificationKind.resetPassword,
            file: 'notification.reset-password.template.hbs',
            subject: 'Reset Password',
        },
        {
            name: EnumNotificationKind.forgotPassword,
            file: 'notification.forgot-password.template.hbs',
            subject: 'Forgot Password',
        },
        {
            name: EnumNotificationKind.resetMfaByAdmin,
            file: 'notification.reset-mfa-by-admin.template.hbs',
            subject: 'Reset Two Factor By Admin',
        },
        {
            name: EnumNotificationKind.reauthenticationOtp,
            file: 'notification.reauthentication-otp.template.hbs',
            subject: 'Confirmation Code',
        },
        {
            name: EnumNotificationKind.changeMfa,
            file: 'notification.change-mfa.template.hbs',
            subject: 'Multi-factor Authentication Changed',
        },
        {
            name: EnumNotificationKind.loginLocked,
            file: 'notification.login-locked.template.hbs',
            subject: 'Login Locked',
        },
        {
            name: EnumNotificationKind.existingAccountSignUp,
            file: 'notification.existing-account-sign-up.template.hbs',
            subject: 'You Already Have an Account',
        },
        {
            name: EnumNotificationKind.newDeviceLogin,
            file: 'notification.new-device-login.template.hbs',
            subject: 'Device Login',
        },
        {
            name: EnumNotificationKind.publishTermPolicy,
            file: 'notification.publish-term-policy.template.hbs',
            subject: 'Publish Term Policy',
        },
        {
            name: EnumNotificationKind.processResult,
            file: 'notification.process-result.template.hbs',
            subject: '{{title}}',
        },
        {
            name: EnumNotificationKind.workspaceInvite,
            file: 'notification.workspace-invite.template.hbs',
            subject: 'Workspace Invite',
        },
        {
            name: EnumNotificationKind.workspaceJoinRequest,
            file: 'notification.workspace-join-request.template.hbs',
            subject: 'New Workspace Join Request',
        },
        {
            name: EnumNotificationKind.workspaceJoinAccepted,
            file: 'notification.workspace-join-accepted.template.hbs',
            subject: 'Workspace Join Request Accepted',
        },
        {
            name: EnumNotificationKind.workspaceJoinRejected,
            file: 'notification.workspace-join-rejected.template.hbs',
            subject: 'Workspace Join Request Rejected',
        },
    ];
    let service: NotificationTemplateService;

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                NotificationTemplateService,
                { provide: AwsSesService, useValue: awsSesService },
            ],
        }).compile();
        service = module.get(NotificationTemplateService);
    });

    describe('emailUpsertAll', () => {
        const names = buildTemplateNames(templates);
        const expectedTemplates = buildExpectedTemplates(
            templates,
            templateDir
        );

        it('upserts every template from its file in one call', async () => {
            awsSesService.upsertTemplates.mockResolvedValue(undefined);

            await expect(
                service.emailUpsertAll(names)
            ).resolves.toBeUndefined();
            expect(awsSesService.upsertTemplates).toHaveBeenCalledTimes(1);
            expect(awsSesService.upsertTemplates).toHaveBeenCalledWith(
                expectedTemplates
            );
        });

        it('rethrows the AwsUnavailableException the upsert call rejects with unchanged', async () => {
            const error = new AwsUnavailableException(new Error('ses down'));
            awsSesService.upsertTemplates.mockRejectedValue(error);

            await expect(
                service.emailUpsertAll([EnumNotificationKind.workspaceInvite])
            ).rejects.toBe(error);
        });

        it('throws an AppUnknownException naming the upsert when the upsert call rejects', async () => {
            const error = new Error('ses down');
            awsSesService.upsertTemplates.mockRejectedValue(error);

            await expect(
                service.emailUpsertAll([EnumNotificationKind.workspaceInvite])
            ).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: error,
                description: 'Failed to upsert email templates',
            });
        });
    });

    describe('emailDeleteAll', () => {
        it('deletes every template in one call', async () => {
            awsSesService.deleteTemplates.mockResolvedValue(undefined);

            await expect(
                service.emailDeleteAll([
                    EnumNotificationKind.welcome,
                    EnumNotificationKind.resetPassword,
                    EnumNotificationKind.existingAccountSignUp,
                ])
            ).resolves.toBeUndefined();
            expect(awsSesService.deleteTemplates).toHaveBeenCalledTimes(1);
            expect(awsSesService.deleteTemplates).toHaveBeenCalledWith([
                { name: EnumNotificationKind.welcome },
                { name: EnumNotificationKind.resetPassword },
                { name: EnumNotificationKind.existingAccountSignUp },
            ]);
        });

        it('rethrows the AwsUnavailableException the delete call rejects with unchanged', async () => {
            const error = new AwsUnavailableException(new Error('ses down'));
            awsSesService.deleteTemplates.mockRejectedValue(error);

            await expect(
                service.emailDeleteAll([EnumNotificationKind.welcome])
            ).rejects.toBe(error);
        });

        it('throws an AppUnknownException naming the delete when the delete call rejects', async () => {
            const error = new Error('ses down');
            awsSesService.deleteTemplates.mockRejectedValue(error);

            await expect(
                service.emailDeleteAll([EnumNotificationKind.welcome])
            ).rejects.toMatchObject({
                constructor: AppUnknownException,
                rawError: error,
                description: 'Failed to delete email templates',
            });
        });
    });
});
