import type { IActivityLogMetadata } from '@modules/activity-log/interfaces/activity-log.interface';
import type { DeviceRequestDto } from '@modules/device/dtos/request/device.request.dto';
import type {
    IDeviceIdentity,
    IDeviceOwnership,
} from '@modules/device/interfaces/device.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class DeviceUtil {
    toIdentity(device: DeviceRequestDto): IDeviceIdentity {
        return {
            fingerprint: device.fingerprint,
            name: device.name ?? null,
            platform: device.platform,
            notificationToken: device.notificationToken ?? null,
        };
    }

    mapActivityLogMetadata(
        deviceOwnership: IDeviceOwnership,
        sessionCount: number
    ): IActivityLogMetadata {
        return {
            deviceOwnershipId: deviceOwnership.id,
            deviceId: deviceOwnership.deviceId,
            sessionCount,
        };
    }
}
