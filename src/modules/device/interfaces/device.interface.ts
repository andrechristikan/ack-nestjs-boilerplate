import { EnumDevicePlatform } from '@generated/prisma-client/client';
import type { Device, DeviceOwnership } from '@generated/prisma-client/client';
import type {
    IUserRef,
    IUserRefView,
} from '@modules/user/interfaces/user.interface';

export interface IDeviceIdentity {
    fingerprint: string;
    name: string | null;
    platform: EnumDevicePlatform;
    notificationToken: string | null;
}

export interface IDeviceLoginUpsert {
    device: Device;
    deviceOwnership: DeviceOwnership;
    isNewDevice: boolean;
    otherOwnershipIds: string[];
}

export interface IDeviceOwnershipLoginUpsert {
    deviceOwnership: DeviceOwnership;
    isNewOwnership: boolean;
}

export interface IDeviceOwnership extends DeviceOwnership {
    device: Device;
    user: IUserRef;
    revokedBy: IUserRef | null;
    _count: {
        sessions: number;
    };
}

export interface IDeviceOwnershipView extends Omit<
    IDeviceOwnership,
    'user' | 'revokedBy'
> {
    user: IUserRefView;
    revokedBy: IUserRefView | null;
    activeSessionCount: number;
    isCurrentDevice: boolean;
}

export interface IDeviceOwnershipSessionRef {
    id: string;
}

export interface IDeviceOwnershipWithSession extends IDeviceOwnership {
    sessions: IDeviceOwnershipSessionRef[];
}

export interface IDeviceRefresh {
    name: string | null;
    platform: EnumDevicePlatform;
    notificationToken: string | null;
}
