import {
    EnumNotificationChannel,
    EnumNotificationType,
} from '@generated/prisma-client/client';
import type { INotificationUserSettingPreference } from '@modules/notification/interfaces/notification.interface';

export function buildInactiveNotificationSettings(): INotificationUserSettingPreference[] {
    return [
        EnumNotificationType.userActivity,
        EnumNotificationType.securityAlert,
        EnumNotificationType.transactional,
        EnumNotificationType.marketing,
    ].flatMap(type =>
        Object.values(EnumNotificationChannel).map(channel => ({
            type,
            channel,
            isActive: false,
        }))
    );
}
