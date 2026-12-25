import { CacheService } from '@common/cache/services/cache.service';
import { MigrationSeedBase } from '@migration/bases/migration.seed.base';
import type { IMigrationSeed } from '@migration/interfaces/migration.seed.interface';
import { EnumNotificationKind } from '@modules/notification/enums/notification.enum';
import type { INotificationTemplateName } from '@modules/notification/interfaces/notification.interface';
import { NotificationTemplateService } from '@modules/notification/services/notification.template.service';
import { Logger } from '@nestjs/common';
import { Command } from 'nest-commander';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';

@Command({
    name: 'templateEmailNotification',
    description: 'Seed/Remove Emails',
    allowUnknownOptions: false,
})
export class MigrationTemplateEmailNotificationSeed
    extends MigrationSeedBase
    implements IMigrationSeed
{
    private readonly logger = new Logger(
        MigrationTemplateEmailNotificationSeed.name
    );

    constructor(
        protected override readonly cacheService: CacheService,
        private readonly notificationTemplateService: NotificationTemplateService
    ) {
        super(cacheService);
    }

    async seed(): Promise<void> {
        this.logger.log('Seeding Emails...');

        const templates: { kind: INotificationTemplateName; label: string }[] =
            [
                {
                    kind: EnumNotificationKind.changePassword,
                    label: 'Change Password',
                },
                {
                    kind: EnumNotificationKind.welcomeSocial,
                    label: 'Welcome Social',
                },
                {
                    kind: EnumNotificationKind.welcomeByAdmin,
                    label: 'Welcome By Admin',
                },
                {
                    kind: EnumNotificationKind.verifiedEmail,
                    label: 'Email Verified',
                },
                {
                    kind: EnumNotificationKind.forgotPassword,
                    label: 'Forgot Password',
                },
                {
                    kind: EnumNotificationKind.verifiedMobileNumber,
                    label: 'Mobile Number Verified',
                },
                {
                    kind: EnumNotificationKind.temporaryPasswordByAdmin,
                    label: 'Temporary Password',
                },
                {
                    kind: EnumNotificationKind.verificationEmail,
                    label: 'Verification',
                },
                { kind: EnumNotificationKind.welcome, label: 'Welcome' },
                {
                    kind: EnumNotificationKind.resetMfaByAdmin,
                    label: 'Reset Two Factor By Admin',
                },
                {
                    kind: EnumNotificationKind.newDeviceLogin,
                    label: 'New Device Login',
                },
                {
                    kind: EnumNotificationKind.changeMfa,
                    label: 'Change MFA',
                },
                {
                    kind: EnumNotificationKind.loginLocked,
                    label: 'Login Locked',
                },
                {
                    kind: EnumNotificationKind.publishTermPolicy,
                    label: 'Publish Term Policy',
                },
                {
                    kind: EnumNotificationKind.processResult,
                    label: 'Process Result',
                },
                {
                    kind: EnumNotificationKind.resetPassword,
                    label: 'Reset Password',
                },
                {
                    kind: EnumNotificationKind.workspaceInvite,
                    label: 'Workspace Invite',
                },
                {
                    kind: EnumNotificationKind.workspaceJoinRequest,
                    label: 'Workspace Join Request',
                },
                {
                    kind: EnumNotificationKind.workspaceJoinAccepted,
                    label: 'Workspace Join Accepted',
                },
                {
                    kind: EnumNotificationKind.workspaceJoinRejected,
                    label: 'Workspace Join Rejected',
                },
                {
                    kind: EnumNotificationKind.reauthenticationOtp,
                    label: 'Reauthentication Otp',
                },
                {
                    kind: EnumNotificationKind.existingAccountSignUp,
                    label: 'Existing Account Sign Up',
                },
            ];

        for (const { label } of templates) {
            this.logger.log(`${label} Email template, upserting...`);
        }

        try {
            await this.notificationTemplateService.emailUpsertAll(
                templates.map(({ kind }) => kind)
            );
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(
                error,
                'Seeding email templates failed'
            );
        }

        this.logger.log('Emails seeded successfully.');

        return;
    }

    async remove(): Promise<void> {
        this.logger.log('Removing back Emails...');

        try {
            await this.notificationTemplateService.emailDeleteAll([
                EnumNotificationKind.changePassword,
                EnumNotificationKind.welcomeSocial,
                EnumNotificationKind.welcomeByAdmin,
                EnumNotificationKind.verifiedEmail,
                EnumNotificationKind.forgotPassword,
                EnumNotificationKind.verifiedMobileNumber,
                EnumNotificationKind.temporaryPasswordByAdmin,
                EnumNotificationKind.verificationEmail,
                EnumNotificationKind.welcome,
                EnumNotificationKind.resetMfaByAdmin,
                EnumNotificationKind.newDeviceLogin,
                EnumNotificationKind.changeMfa,
                EnumNotificationKind.loginLocked,
                EnumNotificationKind.publishTermPolicy,
                EnumNotificationKind.processResult,
                EnumNotificationKind.resetPassword,
                EnumNotificationKind.workspaceInvite,
                EnumNotificationKind.workspaceJoinRequest,
                EnumNotificationKind.workspaceJoinAccepted,
                EnumNotificationKind.workspaceJoinRejected,
                EnumNotificationKind.reauthenticationOtp,
                EnumNotificationKind.existingAccountSignUp,
            ]);
        } catch (error: unknown) {
            if (error instanceof AppBaseException) {
                throw error;
            }

            throw new AppUnknownException(
                error,
                'Removing email templates failed'
            );
        }

        this.logger.log('Emails removed successfully.');

        return;
    }
}
