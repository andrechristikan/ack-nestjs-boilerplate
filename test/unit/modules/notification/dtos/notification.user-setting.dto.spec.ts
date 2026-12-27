import {
    EnumNotificationChannel,
    EnumNotificationType,
} from '@generated/prisma-client/client';
import { NotificationUserSettingSchema } from '@modules/notification/dtos/notification.user-setting.dto';

describe('NotificationUserSettingSchema', () => {
    const row = {
        id: '507f1f77bcf86cd799439011',
        userId: '507f1f77bcf86cd799439011',
        type: EnumNotificationType.userActivity,
        channel: EnumNotificationChannel.email,
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: '507f1f77bcf86cd799439011',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: '507f1f77bcf86cd799439011',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = NotificationUserSettingSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = NotificationUserSettingSchema.parse({
            ...row,
            extra: 'unexpected',
        });

        expect(result).toEqual(row);
    });

    it('omits deletedAt and deletedBy even when present on the input', () => {
        const result = NotificationUserSettingSchema.parse({
            ...row,
            deletedAt: new Date('2026-01-01T00:00:00.000Z'),
            deletedBy: '507f1f77bcf86cd799439011',
        });

        expect(result).toEqual(row);
    });

    it('rejects a type outside EnumNotificationType', () => {
        const result = NotificationUserSettingSchema.safeParse({
            ...row,
            type: 'bogus',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['type'], code: 'invalid_value' }),
        ]);
    });

    it('rejects a channel outside EnumNotificationChannel', () => {
        const result = NotificationUserSettingSchema.safeParse({
            ...row,
            channel: 'bogus',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['channel'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(NotificationUserSettingSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(NotificationUserSettingSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(NotificationUserSettingSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(NotificationUserSettingSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(NotificationUserSettingSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(NotificationUserSettingSchema.shape.userId.meta()).toEqual({
            description: 'User ID',
            example: expect.any(String),
        });
        expect(NotificationUserSettingSchema.shape.type.meta()).toEqual({
            description: 'Notification type',
            example: EnumNotificationType.securityAlert,
        });
        expect(NotificationUserSettingSchema.shape.channel.meta()).toEqual({
            description: 'Notification channel',
            example: EnumNotificationChannel.email,
        });
        expect(NotificationUserSettingSchema.shape.isActive.meta()).toEqual({
            description: 'Whether the notification is active',
            example: true,
            default: true,
        });
    });
});
