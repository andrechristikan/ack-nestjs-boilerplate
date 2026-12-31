import {
    EnumNotificationChannel,
    EnumNotificationType,
} from '@generated/prisma-client/client';
import { NotificationUserSettingSchema } from '@modules/notification/dtos/notification.user-setting.dto';

describe('NotificationUserSettingSchema', () => {
    const row = {
        id: '019b0000-0000-7000-8000-000000000011',
        userId: '019b0000-0000-7000-8000-000000000011',
        type: EnumNotificationType.userActivity,
        channel: EnumNotificationChannel.email,
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: '019b0000-0000-7000-8000-000000000011',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: '019b0000-0000-7000-8000-000000000011',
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
            deletedBy: '019b0000-0000-7000-8000-000000000011',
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
});
