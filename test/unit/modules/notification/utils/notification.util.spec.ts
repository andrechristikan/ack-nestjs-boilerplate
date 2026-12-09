import {
    EnumNotificationChannel,
    EnumNotificationType,
} from '@generated/prisma-client/client';
import { NotificationKindContract } from '@modules/notification/contracts/notification.kind.contract';
import {
    EnumNotificationKind,
    EnumNotificationProcessResultStatus,
} from '@modules/notification/enums/notification.enum';
import { NotificationUtil } from '@modules/notification/utils/notification.util';
import { ConfigService } from '@nestjs/config';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { TestUnitKitConfigValues } from '@test/unit/helpers/test.unit.kit.helper';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { EnumNotificationEmailProcess } from '@modules/notification/enums/notification.enum';
import {
    buildSealedNotificationPayload,
    buildUnsealedNotificationPayloads,
} from '@test/unit/helpers/test.unit.notification-push.helper';
import { buildInactiveNotificationSettings } from '@test/unit/helpers/test.unit.notification.helper';

describe('NotificationUtil', () => {
    const loginAtIso = '2026-03-01T00:05:00.000Z';
    const loginAtRfc2822 = 'Sun, 01 Mar 2026 00:05:00 +0000';
    let util: NotificationUtil;

    beforeEach(() => {
        util = new NotificationUtil(
            buildConfigService({
                ...TestUnitKitConfigValues,
                'notification.idempotencyKey.stepPattern':
                    '{process}-{notificationId}',
            }) as ConfigService,
            new HelperEncryptionService(),
            new HelperDateService(
                buildConfigService(TestUnitKitConfigValues) as ConfigService
            ),
            new HelperStringService()
        );
    });

    describe('decryptPayload', () => {
        it('decrypts a payload sealed for the context with the notification purpose', () => {
            const sealed = buildSealedNotificationPayload('plain', 'user-id');

            expect(util.decryptPayload(sealed, 'user-id')).toBe('plain');
        });

        it('throws when the context differs from the sealed one', () => {
            const sealed = buildSealedNotificationPayload('plain', 'user-id');

            expect(() => util.decryptPayload(sealed, 'other-id')).toThrow();
        });
    });

    describe('encryptPayload', () => {
        it('round-trips through decryptPayload under its context', () => {
            const sealed = util.encryptPayload('plain', 'user-id');

            expect(sealed).not.toBe('plain');
            expect(util.decryptPayload(sealed, 'user-id')).toBe('plain');
        });
    });

    describe('sealSnapshot', () => {
        const user = {
            id: 'user-id',
            email: 'user@example.com',
            username: 'user',
            name: null,
        };

        it('encrypts the email and each distinct token against the user id', () => {
            const result = util.sealSnapshot(user, ['a', 'a', 'b'], null);

            expect(result.username).toBe('user');
            expect(util.decryptPayload(result.encryptedEmail, 'user-id')).toBe(
                'user@example.com'
            );
            expect(
                buildUnsealedNotificationPayloads(
                    result.encryptedTokens,
                    'user-id'
                )
            ).toEqual(['a', 'b']);
        });

        it('yields no encrypted tokens for an empty token list', () => {
            const result = util.sealSnapshot(user, [], null);

            expect(result.encryptedTokens).toEqual([]);
        });

        it('seals the mobile number against the user id', () => {
            const result = util.sealSnapshot(user, [], '+6281234567890');

            expect(result.encryptedMobileNumber).not.toBeNull();
            expect(
                util.decryptPayload(
                    String(result.encryptedMobileNumber),
                    'user-id'
                )
            ).toBe('+6281234567890');
        });

        it('returns a null number when none is given', () => {
            const result = util.sealSnapshot(user, [], null);

            expect(result.encryptedMobileNumber).toBeNull();
        });
    });

    describe('sealContext', () => {
        it('renames and encrypts only the secret fields', () => {
            const result = util.sealContext(
                { userId: 'user-id', proceedBy: 'actor-id', otp: '482913' },
                ['otp'],
                'user-id'
            );

            expect(result).toEqual({
                userId: 'user-id',
                proceedBy: 'actor-id',
                encryptedOtp: expect.any(String),
            });
            expect(
                util.decryptPayload(String(result.encryptedOtp), 'user-id')
            ).toBe('482913');
        });

        it('keeps a null secret as null under its encrypted name without encrypting it', () => {
            const result = util.sealContext(
                {
                    userId: 'admin-id',
                    proceedBy: 'admin-id',
                    reference: 'outbox-id',
                    status: EnumNotificationProcessResultStatus.error,
                    title: 'User import failed',
                    description: 'No user was created.',
                    link: null,
                    linkExpiredAt: null,
                },
                ['link'],
                'admin-id'
            );

            expect(result).toEqual({
                userId: 'admin-id',
                proceedBy: 'admin-id',
                reference: 'outbox-id',
                status: 'error',
                title: 'User import failed',
                description: 'No user was created.',
                encryptedLink: null,
                linkExpiredAt: null,
            });
        });
    });

    describe('toStepKey', () => {
        it('fills the step pattern with the process and the notification id', () => {
            expect(
                util.toStepKey(
                    'notification-id',
                    EnumNotificationEmailProcess.send
                )
            ).toBe('send-notification-id');
        });
    });

    describe('openContext', () => {
        it('decrypts each secret of the kind back into its plain field', () => {
            const result = util.openContext(
                EnumNotificationKind.workspaceInvite,
                {
                    reference: 'WI-ref',
                    encryptedInviteAcceptLink: buildSealedNotificationPayload(
                        'plain-link',
                        'user-id'
                    ),
                },
                'user-id'
            );

            expect(result).toEqual({
                reference: 'WI-ref',
                inviteAcceptLink: 'plain-link',
            });
        });

        it('opens a null sealed secret to null', () => {
            const result = util.openContext(
                EnumNotificationKind.processResult,
                { reference: 'outbox-id', encryptedLink: null },
                'admin-id'
            );

            expect(result).toEqual({ reference: 'outbox-id', link: null });
        });
    });

    describe('toMetadata', () => {
        it('returns the metadata the contract row builds for the kind', () => {
            const result = util.toMetadata(
                EnumNotificationKind.workspaceInvite,
                {
                    workspaceId: 'workspace-id',
                    workspaceName: 'Acme',
                    inviterName: 'Alice',
                    encryptedLink: 'cipher-link',
                },
                'invitee'
            );

            expect(result).toEqual({
                username: 'invitee',
                workspaceId: 'workspace-id',
                workspaceName: 'Acme',
                inviterName: 'Alice',
            });
        });

        it('keeps a secret metadata field sealed under its sealed name for a sealed context', () => {
            const sealed = util.encryptPayload('+6281234567890', 'user-id');

            const result = util.toMetadata(
                EnumNotificationKind.verifiedMobileNumber,
                { reference: 'VRF-abc', encryptedMobileNumber: sealed },
                'ana'
            );

            expect(result).toEqual({
                username: 'ana',
                encryptedMobileNumber: sealed,
            });
        });

        it('returns a secret metadata field plain under its plain name for an opened context', () => {
            const result = util.toMetadata(
                EnumNotificationKind.verifiedMobileNumber,
                { reference: 'VRF-abc', mobileNumber: '+6281234567890' },
                'ana'
            );

            expect(result).toEqual({
                username: 'ana',
                mobileNumber: '+6281234567890',
            });
        });

        it('keeps a date field as the ISO string the context holds', () => {
            const result = util.toMetadata(
                EnumNotificationKind.newDeviceLogin,
                { loginAt: loginAtIso, loginFrom: 'web' },
                'ana'
            );

            expect(result.loginAt).toBe(loginAtIso);
        });
    });

    describe('toTemplateData', () => {
        it('returns the context values the contract row lists, plus the username', () => {
            const result = util.toTemplateData(
                EnumNotificationKind.workspaceJoinAccepted,
                { workspaceId: 'workspace-id', workspaceName: 'Acme' },
                'user'
            );

            expect(result).toEqual({ username: 'user', workspaceName: 'Acme' });
        });

        it('formats each date field of the kind to RFC 2822', () => {
            const result = util.toTemplateData(
                EnumNotificationKind.newDeviceLogin,
                { loginFrom: 'web', loginAt: loginAtIso },
                'ana'
            );

            expect(result.loginAt).toBe(loginAtRfc2822);
            expect(result.loginFrom).toBe('web');
        });

        it.each([
            [EnumNotificationProcessResultStatus.success, '#2e7d32'],
            [EnumNotificationProcessResultStatus.warning, '#ed6c02'],
            [EnumNotificationProcessResultStatus.error, '#d32f2f'],
        ])(
            'adds the %s status color and formats the link expiry for a processResult',
            (status, color) => {
                const result = util.toTemplateData(
                    EnumNotificationKind.processResult,
                    {
                        status,
                        title: 'User export ready',
                        description: '12 users were exported.',
                        link: 'https://s3.test/export.csv',
                        linkExpiredAt: loginAtIso,
                    },
                    'ana'
                );

                expect(result).toEqual({
                    username: 'ana',
                    status,
                    title: 'User export ready',
                    description: '12 users were exported.',
                    link: 'https://s3.test/export.csv',
                    linkExpiredAt: loginAtRfc2822,
                    statusColor: color,
                });
            }
        );

        it('answers an empty link and an empty expiry for a processResult with none', () => {
            const result = util.toTemplateData(
                EnumNotificationKind.processResult,
                {
                    status: EnumNotificationProcessResultStatus.error,
                    title: 'User import failed',
                    description: 'No user was created.',
                    link: null,
                    linkExpiredAt: null,
                },
                'ana'
            );

            expect(result).toMatchObject({ link: '', linkExpiredAt: '' });
        });

        it('adds no status color for another kind', () => {
            const result = util.toTemplateData(
                EnumNotificationKind.workspaceJoinAccepted,
                { workspaceId: 'workspace-id', workspaceName: 'Acme' },
                'user'
            );

            expect(result).not.toHaveProperty('statusColor');
        });
    });

    describe('toDisplayProperties', () => {
        it('formats the date fields of the kind and keeps every other value', () => {
            const result = util.toDisplayProperties(
                EnumNotificationKind.newDeviceLogin,
                { username: 'ana', loginAt: loginAtIso, loginFrom: 'web' }
            );

            expect(result).toEqual({
                username: 'ana',
                loginAt: loginAtRfc2822,
                loginFrom: 'web',
            });
        });

        it('skips a date field the properties do not hold', () => {
            const result = util.toDisplayProperties(
                EnumNotificationKind.workspaceInvite,
                { username: 'ana', workspaceName: 'Acme' }
            );

            expect(result).toEqual({ username: 'ana', workspaceName: 'Acme' });
        });

        it('returns the properties as they are for a kind with no date field', () => {
            const properties = { username: 'ana', version: 3 };

            const result = util.toDisplayProperties(
                EnumNotificationKind.publishTermPolicy,
                properties
            );

            expect(result).toEqual(properties);
        });
    });

    describe('resolveChannels', () => {
        const userActivityEmailOff = {
            type: EnumNotificationType.userActivity,
            channel: EnumNotificationChannel.email,
            isActive: false,
        };
        const userActivityInAppOff = {
            type: EnumNotificationType.userActivity,
            channel: EnumNotificationChannel.inApp,
            isActive: false,
        };
        const securityAlertEmailOff = {
            type: EnumNotificationType.securityAlert,
            channel: EnumNotificationChannel.email,
            isActive: false,
        };
        const marketingEmailOff = {
            type: EnumNotificationType.marketing,
            channel: EnumNotificationChannel.email,
            isActive: false,
        };

        it('returns every contract channel when the user has no setting rows', () => {
            expect(
                util['resolveChannels'](
                    EnumNotificationKind.workspaceInvite,
                    []
                )
            ).toEqual([
                ...NotificationKindContract.workspaceInvite.pendingChannels,
                ...NotificationKindContract.workspaceInvite.deliveredChannels,
            ]);
        });

        it.each(Object.values(EnumNotificationKind))(
            'includes inApp for %s when the user has no setting rows',
            kind => {
                expect(util['resolveChannels'](kind, [])).toContain(
                    EnumNotificationChannel.inApp
                );
            }
        );

        it('drops inApp for verifiedEmail when the user disabled it', () => {
            expect(
                util['resolveChannels'](EnumNotificationKind.verifiedEmail, [
                    userActivityInAppOff,
                ])
            ).not.toContain(EnumNotificationChannel.inApp);
        });

        it.each([
            EnumNotificationKind.loginLocked,
            EnumNotificationKind.reauthenticationOtp,
        ])('keeps inApp for %s whatever the settings', kind => {
            const settings = buildInactiveNotificationSettings();
            expect(util['resolveChannels'](kind, settings)).toContain(
                EnumNotificationChannel.inApp
            );
        });

        it('drops a channel the user disabled for a configurable type', () => {
            const channels = util['resolveChannels'](
                EnumNotificationKind.workspaceInvite,
                [userActivityEmailOff]
            );
            expect(channels).not.toContain(EnumNotificationChannel.email);
        });

        it('drops inApp when disabled and keeps silent', () => {
            const channels = util['resolveChannels'](
                EnumNotificationKind.welcome,
                [userActivityInAppOff]
            );
            expect(channels).not.toContain(EnumNotificationChannel.inApp);
            expect(channels).toContain(EnumNotificationChannel.silent);
        });

        it('returns email, push, silent, and inApp for changeMfa whatever the settings', () => {
            expect(
                util['resolveChannels'](EnumNotificationKind.changeMfa, [
                    securityAlertEmailOff,
                    userActivityEmailOff,
                    userActivityInAppOff,
                ])
            ).toEqual([
                EnumNotificationChannel.email,
                EnumNotificationChannel.push,
                EnumNotificationChannel.silent,
                EnumNotificationChannel.inApp,
            ]);
        });

        it('returns no channel when only silent survives the disabled settings', () => {
            expect(
                util['resolveChannels'](EnumNotificationKind.welcome, [
                    userActivityEmailOff,
                    userActivityInAppOff,
                ])
            ).toEqual([]);
        });

        it('ignores settings for a mandatory kind', () => {
            expect(
                util['resolveChannels'](
                    EnumNotificationKind.verificationEmail,
                    [userActivityEmailOff]
                )
            ).toContain(EnumNotificationChannel.email);
        });

        it.each([
            EnumNotificationKind.temporaryPasswordByAdmin,
            EnumNotificationKind.resetPassword,
            EnumNotificationKind.resetMfaByAdmin,
        ])('lists %s as mandatory so no setting reaches it', kind => {
            expect(NotificationKindContract[kind].isMandatory).toBe(true);
        });

        it.each([
            EnumNotificationKind.resetMfaByAdmin,
            EnumNotificationKind.newDeviceLogin,
        ])('pends email, push, and sms for %s', kind => {
            expect(NotificationKindContract[kind].pendingChannels).toEqual([
                EnumNotificationChannel.email,
                EnumNotificationChannel.push,
                EnumNotificationChannel.sms,
            ]);
        });

        it('ignores settings for a non-configurable type', () => {
            expect(
                util['resolveChannels'](EnumNotificationKind.newDeviceLogin, [
                    securityAlertEmailOff,
                ])
            ).toContain(EnumNotificationChannel.email);
        });

        it('ignores a disabled row of another type', () => {
            expect(
                util['resolveChannels'](EnumNotificationKind.workspaceInvite, [
                    marketingEmailOff,
                ])
            ).toContain(EnumNotificationChannel.email);
        });
    });

    describe('toSealedField', () => {
        it('returns the encrypted field name', () => {
            expect(util['toSealedField']('link')).toBe('encryptedLink');
        });
    });
});
