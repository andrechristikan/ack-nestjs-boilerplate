import {
    EnumDeviceNotificationProvider,
    EnumDevicePlatform,
} from '@generated/prisma-client/client';
import { DeviceOwnershipResponseSchema } from '@modules/device/dtos/response/device.ownership.response.dto';

describe('DeviceOwnershipResponseSchema', () => {
    const createdAt: Date = new Date('2026-01-01T00:00:00.000Z');
    const device = {
        id: 'device-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt: createdAt,
        updatedBy: 'user-1',
        name: 'iPhone 12',
        platform: EnumDevicePlatform.ios,
        lastActiveAt: createdAt,
    };
    const row = {
        id: 'device-ownership-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt: createdAt,
        updatedBy: 'user-1',
        deviceId: 'device-1',
        device,
        userId: 'user-1',
        notificationProvider: EnumDeviceNotificationProvider.apns,
        revokedAt: null,
        isRevoked: false,
        revokedById: null,
        revokedBy: null,
        activeSessionCount: 2,
        isCurrentDevice: true,
    };

    it('includes the photo from the revokedBy documentation example', () => {
        expect(
            DeviceOwnershipResponseSchema.shape.revokedBy.meta()?.example
        ).toHaveProperty('photo');
    });
    it('parses a row into exactly the declared fields', () => {
        const result = DeviceOwnershipResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips deletedAt, deletedBy, and an undeclared key', () => {
        const result = DeviceOwnershipResponseSchema.parse({
            ...row,
            deletedAt: createdAt,
            deletedBy: 'user-1',
            secret: 'top-secret',
        });

        expect(result).toEqual(row);
    });

    it('parses a revoked ownership with the revoking user embedded', () => {
        const revokedBy = {
            id: 'user-2',
            createdAt,
            createdBy: 'user-2',
            updatedAt: createdAt,
            updatedBy: 'user-2',
            deletedAt: null,
            deletedBy: null,
            name: 'Jane Doe',
            username: 'jane',
            photo: {
                key: 'users/photo.png',
                contentType: 'image/png',
                size: 64,
                url: 'https://cdn.example.com/users/photo.png',
            },
        };

        const result = DeviceOwnershipResponseSchema.parse({
            ...row,
            revokedAt: createdAt,
            isRevoked: true,
            revokedById: 'user-2',
            revokedBy: {
                ...revokedBy,
                photo: {
                    key: 'users/photo.png',
                    disk: 'public',
                    contentType: 'image/png',
                    url: 'https://cdn.example.com/users/photo.png',
                    size: 64,
                    etag: null,
                },
            },
        });

        expect(result).toEqual({
            ...row,
            revokedAt: createdAt,
            isRevoked: true,
            revokedById: 'user-2',
            revokedBy,
        });
    });

    it('declares the description and example of every field', () => {
        expect(DeviceOwnershipResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(DeviceOwnershipResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(DeviceOwnershipResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(DeviceOwnershipResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(DeviceOwnershipResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(DeviceOwnershipResponseSchema.shape.deviceId.meta()).toEqual({
            description: 'Device ID',
            example: expect.any(String),
        });
        expect(DeviceOwnershipResponseSchema.shape.device.meta()).toEqual({
            description: 'Device information',
            example: {
                id: expect.any(String),
                createdAt: expect.any(Date),
                createdBy: expect.any(String),
                updatedAt: expect.any(Date),
                updatedBy: expect.any(String),
                name: expect.any(String),
                platform: EnumDevicePlatform.android,
                lastActiveAt: expect.any(Date),
            },
        });
        expect(
            DeviceOwnershipResponseSchema.shape.notificationProvider.meta()
        ).toEqual({
            description: 'Notification provider of the ownership token',
            example: EnumDeviceNotificationProvider.fcm,
        });
        expect(DeviceOwnershipResponseSchema.shape.userId.meta()).toEqual({
            description: 'User ID who owns the device',
            example: expect.any(String),
        });
        expect(DeviceOwnershipResponseSchema.shape.revokedAt.meta()).toEqual({
            description: 'Date the device ownership was revoked',
            example: expect.any(Date),
        });
        expect(DeviceOwnershipResponseSchema.shape.isRevoked.meta()).toEqual({
            description: 'Indicates if the device ownership is revoked',
            example: true,
        });
        expect(DeviceOwnershipResponseSchema.shape.revokedById.meta()).toEqual({
            description: 'User ID who revoked the device ownership',
            example: expect.any(String),
        });
        expect(DeviceOwnershipResponseSchema.shape.revokedBy.meta()).toEqual({
            description: 'User who revoked the device ownership',
            example: {
                id: expect.any(String),
                createdAt: expect.any(Date),
                createdBy: expect.any(String),
                updatedAt: expect.any(Date),
                updatedBy: expect.any(String),
                deletedAt: expect.any(Date),
                deletedBy: expect.any(String),
                name: expect.any(String),
                username: expect.any(String),
                photo: {
                    key: expect.any(String),
                    contentType: 'image/jpeg',
                    size: 48213,
                    url: expect.any(String),
                },
            },
        });
        expect(
            DeviceOwnershipResponseSchema.shape.activeSessionCount.meta()
        ).toEqual({
            description: 'Session count for the device',
            example: 5,
        });
        expect(
            DeviceOwnershipResponseSchema.shape.isCurrentDevice.meta()
        ).toEqual({
            description: 'Indicates if this is the current active device',
            example: true,
        });
    });
});
