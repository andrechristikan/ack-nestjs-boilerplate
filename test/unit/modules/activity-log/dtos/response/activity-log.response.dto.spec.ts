import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogResponseSchema } from '@modules/activity-log/dtos/response/activity-log.response.dto';

describe('ActivityLogResponseSchema', () => {
    const createdAt: Date = new Date('2026-01-01T00:00:00.000Z');
    const userAgent = {
        ua: 'test-agent',
        browser: null,
        cpu: { architecture: null },
        device: { type: null, vendor: null, model: null },
        engine: { name: null, version: null },
        os: { name: null, version: null },
    };
    const row = {
        id: 'activity-log-1',
        createdAt,
        createdBy: 'user-1',
        userId: 'user-1',
        apiKeyId: 'api-key-1',
        user: {
            id: 'user-1',
            createdAt,
            createdBy: 'user-1',
            updatedAt: createdAt,
            updatedBy: 'user-1',
            deletedAt: null,
            deletedBy: null,
            name: 'Jane Doe',
            username: 'jane',
            photo: null,
        },
        action: EnumActivityLogAction.userLoggedInWithCredential,
        description: 'User login with credential',
        ipAddress: '127.0.0.1',
        userAgent,
        geoLocation: null,
        metadata: null,
    };

    it('preserves a resolved embedded user photo and strips storage metadata', () => {
        const photo = {
            key: 'users/photo.png',
            contentType: 'image/png',
            size: 64,
            url: 'https://cdn.example.com/users/photo.png',
        };
        const result = ActivityLogResponseSchema.parse({
            ...row,
            user: { ...row.user, photo: { ...photo, size: 64, etag: null } },
        });
        expect(result).toEqual({ ...row, user: { ...row.user, photo } });
    });
    it('declares a user photo example with exactly the storage asset keys', () => {
        const example = ActivityLogResponseSchema.shape.user.meta()
            ?.example as { photo: Record<string, unknown> };

        expect(Object.keys(example.photo).sort()).toEqual([
            'contentType',
            'key',
            'size',
            'url',
        ]);
    });

    it('parses a row into exactly the declared fields', () => {
        const result = ActivityLogResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a row with createdBy, userAgent, ipAddress, and geoLocation all null', () => {
        const masked = {
            ...row,
            createdBy: null,
            userAgent: null,
            ipAddress: null,
            geoLocation: null,
        };

        expect(ActivityLogResponseSchema.parse(masked)).toEqual(masked);
    });

    it('parses a row with apiKeyId null', () => {
        const masked = { ...row, apiKeyId: null };

        expect(ActivityLogResponseSchema.parse(masked)).toEqual(masked);
    });

    it('strips updatedAt, updatedBy, deletedAt, deletedBy, and an undeclared key', () => {
        const result = ActivityLogResponseSchema.parse({
            ...row,
            updatedAt: createdAt,
            updatedBy: 'user-1',
            deletedAt: createdAt,
            deletedBy: 'user-1',
            secret: 'top-secret',
        });

        expect(result).toEqual(row);
    });

    it('rejects an action outside the enum', () => {
        const result = ActivityLogResponseSchema.safeParse({
            ...row,
            action: 'notAnAction',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['action'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(ActivityLogResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(ActivityLogResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(ActivityLogResponseSchema.shape.createdBy.meta()).toEqual({
            description:
                'Identifier of the user who performed the action; `null` on the shared scope for an entry another actor created.',
            example: expect.any(String),
        });
        expect(ActivityLogResponseSchema.shape.userId.meta()).toEqual({
            description:
                'Identifier of the user this entry belongs to: the actor for payload actions, the affected user for target actions',
            example: expect.any(String),
        });
        expect(ActivityLogResponseSchema.shape.apiKeyId.meta()).toEqual({
            description:
                'Identifier of the API key the request came with; `null` on the shared scope.',
            example: expect.any(String),
        });
        expect(ActivityLogResponseSchema.shape.user.meta()).toEqual({
            description:
                'Embedded user this entry belongs to: the actor for payload actions, the affected user for target actions',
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
        expect(ActivityLogResponseSchema.shape.action.meta()).toEqual({
            description: 'Action recorded in the activity log',
            example: EnumActivityLogAction.userLoggedInWithCredential,
        });
        expect(ActivityLogResponseSchema.shape.description.meta()).toEqual({
            description: 'Description of the activity log',
            example: 'User login with credential',
        });
        expect(ActivityLogResponseSchema.shape.ipAddress.meta()).toEqual({
            description:
                'The request IP address of the actor; `null` on the shared scope for an entry another actor created.',
            example: expect.any(String),
        });
        expect(ActivityLogResponseSchema.shape.userAgent.meta()).toEqual({
            description:
                'Parsed user agent of the request that produced the log; `null` on the shared scope for an entry another actor created.',
            example: {
                ua: expect.any(String),
                browser: {
                    name: 'Chrome',
                    version: '112.0.5615.49',
                    major: '112',
                    type: 'mobile',
                },
                cpu: { architecture: 'amd64' },
                device: { type: 'mobile', vendor: 'Apple', model: 'iPhone' },
                engine: { name: 'WebKit', version: '537.36' },
                os: { name: 'iOS', version: '16.3.1' },
            },
        });
        expect(ActivityLogResponseSchema.shape.geoLocation.meta()).toEqual({
            description:
                'Geo-location of the request that produced the log; `null` when unresolved, and on the shared scope for an entry another actor created.',
            example: {
                latitude: expect.any(Number),
                longitude: expect.any(Number),
                country: expect.any(String),
                region: expect.any(String),
                city: expect.any(String),
            },
        });
        expect(ActivityLogResponseSchema.shape.metadata.meta()).toEqual({
            description:
                'Metadata recorded with the entry; the keys present depend on the action',
            example: {
                targetUserId: expect.any(String),
                targetUsername: expect.any(String),
                timestamp: expect.any(String),
            },
        });
    });
});
