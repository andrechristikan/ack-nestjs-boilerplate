import {
    EnumApiKeyType,
    EnumNotificationChannel,
    EnumNotificationType,
    EnumRoleType,
    EnumTermPolicyType,
} from '@generated/prisma-client/client';
import { ActivityLogMetadataResponseSchema } from '@modules/activity-log/dtos/response/activity-log.metadata.response.dto';

describe('ActivityLogMetadataResponseSchema', () => {
    const row = {
        targetUserId: 'user-1',
        targetUsername: 'jane',
        actorUserId: 'user-2',
        timestamp: '2026-01-01T00:00:00.000Z',
        sessionId: 'session-1',
        sessionCount: 2,
        deviceOwnershipId: 'device-ownership-1',
        deviceId: 'device-1',
        workspaceInviteId: 'invite-1',
        userCount: 10,
        apiKeyId: 'api-key-1',
        apiKeyName: 'main key',
        apiKeyType: 'default',
        roleId: 'role-1',
        roleName: 'admin',
        roleType: 'admin',
        termPolicyId: 'term-policy-1',
        termPolicyType: 'termsOfService',
        termPolicyVersion: 1,
        channel: 'email',
        type: 'userActivity',
        isActive: true,
        workspaceId: 'workspace-1',
        previousOwnerUserId: 'user-3',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = ActivityLogMetadataResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('keeps the count an export entry stores', () => {
        const result = ActivityLogMetadataResponseSchema.parse({ count: 3 });

        expect(result).toEqual({ count: 3 });
    });

    it('parses an empty row', () => {
        const result = ActivityLogMetadataResponseSchema.parse({});

        expect(result).toEqual({});
    });

    it('strips an undeclared key', () => {
        const result = ActivityLogMetadataResponseSchema.parse({
            ...row,
            secret: 'top-secret',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(
            ActivityLogMetadataResponseSchema.shape.targetUserId.meta()
        ).toEqual({
            description: 'Identifier of the user the action was performed on',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.targetUsername.meta()
        ).toEqual({
            description: 'Username of the user the action was performed on',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.actorUserId.meta()
        ).toEqual({
            description: 'Identifier of the user who performed the action',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.timestamp.meta()
        ).toEqual({
            description:
                'Time of the affected record when the action was recorded',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.workspaceId.meta()
        ).toEqual({
            description: 'Identifier of the affected workspace',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.previousOwnerUserId.meta()
        ).toEqual({
            description:
                'Identifier of the user who owned the workspace before the transfer',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.sessionId.meta()
        ).toEqual({
            description: 'Identifier of the affected session',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.sessionCount.meta()
        ).toEqual({
            description: 'Number of sessions revoked by the action',
            example: 2,
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.deviceOwnershipId.meta()
        ).toEqual({
            description: 'Identifier of the affected device ownership',
            example: expect.any(String),
        });
        expect(ActivityLogMetadataResponseSchema.shape.deviceId.meta()).toEqual(
            {
                description: 'Identifier of the affected device',
                example: expect.any(String),
            }
        );
        expect(
            ActivityLogMetadataResponseSchema.shape.workspaceInviteId.meta()
        ).toEqual({
            description: 'Identifier of the affected workspace invite',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.userCount.meta()
        ).toEqual({
            description: 'Number of users created by an import',
            example: 10,
        });
        expect(ActivityLogMetadataResponseSchema.shape.count.meta()).toEqual({
            description: 'Number of rows an export wrote',
            example: 10,
        });
        expect(ActivityLogMetadataResponseSchema.shape.apiKeyId.meta()).toEqual(
            {
                description: 'Identifier of the affected API key',
                example: expect.any(String),
            }
        );
        expect(
            ActivityLogMetadataResponseSchema.shape.apiKeyName.meta()
        ).toEqual({
            description: 'Name of the affected API key',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.apiKeyType.meta()
        ).toEqual({
            description: 'Type of the affected API key',
            example: EnumApiKeyType.default,
        });
        expect(ActivityLogMetadataResponseSchema.shape.roleId.meta()).toEqual({
            description: 'Identifier of the affected role',
            example: expect.any(String),
        });
        expect(ActivityLogMetadataResponseSchema.shape.roleName.meta()).toEqual(
            {
                description: 'Name of the affected role',
                example: 'admin',
            }
        );
        expect(ActivityLogMetadataResponseSchema.shape.roleType.meta()).toEqual(
            {
                description: 'Type of the affected role',
                example: EnumRoleType.admin,
            }
        );
        expect(
            ActivityLogMetadataResponseSchema.shape.termPolicyId.meta()
        ).toEqual({
            description: 'Identifier of the affected term policy',
            example: expect.any(String),
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.termPolicyType.meta()
        ).toEqual({
            description: 'Type of the affected term policy',
            example: EnumTermPolicyType.termsOfService,
        });
        expect(
            ActivityLogMetadataResponseSchema.shape.termPolicyVersion.meta()
        ).toEqual({
            description: 'Version of the affected term policy',
            example: 1,
        });
        expect(ActivityLogMetadataResponseSchema.shape.channel.meta()).toEqual({
            description: 'Notification channel of the changed setting',
            example: EnumNotificationChannel.email,
        });
        expect(ActivityLogMetadataResponseSchema.shape.type.meta()).toEqual({
            description: 'Notification type of the changed setting',
            example: EnumNotificationType.userActivity,
        });
        expect(ActivityLogMetadataResponseSchema.shape.isActive.meta()).toEqual(
            {
                description:
                    'Whether the changed notification setting is active',
                example: true,
            }
        );
    });
});
