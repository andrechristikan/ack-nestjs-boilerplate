import { EnumDevicePlatform } from '@generated/prisma-client/client';
import type {
    Device,
    DeviceOwnership,
    Prisma,
} from '@generated/prisma-client/client';
import type { SessionRefSelect } from '@modules/session/constants/session.constant';
import type { UserRefSelect } from '@modules/user/constants/user.constant';
import type { IUserRef } from '@modules/user/interfaces/user.interface';

export interface IDeviceOwnershipInclude {
    device: true;
    user: { select: typeof UserRefSelect };
    revokedBy: { select: typeof UserRefSelect };
    _count: { select: { sessions: { where: Prisma.SessionWhereInput } } };
}

export interface IDeviceOwnershipWithSessionInclude extends IDeviceOwnershipInclude {
    sessions: {
        where: Prisma.SessionWhereInput;
        take: 1;
        select: typeof SessionRefSelect;
    };
}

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

export interface IDeviceOwnershipSessionRef {
    id: string;
}

export interface IDeviceOwnershipWithSession extends IDeviceOwnership {
    sessions: IDeviceOwnershipSessionRef[];
}

export interface IDeviceOwnershipDetail extends IDeviceOwnership {
    activeSessionCount: number;
    isCurrentDevice: boolean;
}

export interface IDeviceRefresh {
    name: string | null;
    platform: EnumDevicePlatform;
    notificationToken: string | null;
}
