import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { EnumProjectMemberRole } from '@generated/prisma-client/client';
import { ProjectMemberResponseSchema } from '@modules/project/dtos/response/project.member.response.dto';

describe('ProjectMemberResponseSchema', () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    const updatedAt = new Date('2026-01-03T03:04:05.000Z');
    const joinedAt = new Date('2026-01-01T00:00:00.000Z');

    const user = {
        id: '507f1f77bcf86cd799439014',
        createdAt,
        createdBy: '507f1f77bcf86cd799439012',
        updatedAt,
        updatedBy: '507f1f77bcf86cd799439012',
        deletedAt: null,
        deletedBy: null,
        email: 'jane@example.com',
        name: 'Jane Smith',
        username: 'meadowlark',
        photo: {
            bucket: 'sample-bucket',
            key: 'users/jane/photo.jpg',
            cdnUrl: 'https://cdn.example.com/users/jane/photo.jpg',
            completedUrl: 'https://cdn.example.com/users/jane/photo.jpg',
            mime: 'image/jpeg',
            extension: 'jpg',
            access: EnumAwsS3Accessibility.public,
            size: 1024,
        },
    };

    const row = {
        id: '507f1f77bcf86cd799439011',
        createdAt,
        createdBy: '507f1f77bcf86cd799439012',
        updatedAt,
        updatedBy: '507f1f77bcf86cd799439012',
        projectId: '507f1f77bcf86cd799439013',
        userId: user.id,
        user,
        role: EnumProjectMemberRole.member,
        joinedAt,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = ProjectMemberResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null photo on the embedded user', () => {
        const result = ProjectMemberResponseSchema.parse({
            ...row,
            user: { ...user, photo: null },
        });

        expect(result).toEqual({ ...row, user: { ...user, photo: null } });
    });

    it('strips deletedAt and deletedBy', () => {
        const result = ProjectMemberResponseSchema.parse({
            ...row,
            deletedAt: new Date('2026-01-04T00:00:00.000Z'),
            deletedBy: '507f1f77bcf86cd799439015',
        });

        expect(result).toEqual(row);
    });

    it('rejects a role outside EnumProjectMemberRole', () => {
        const result = ProjectMemberResponseSchema.safeParse({
            ...row,
            role: 'owner',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['role'], code: 'invalid_value' }),
        ]);
    });

    it('rejects a joinedAt that is not a Date', () => {
        const result = ProjectMemberResponseSchema.safeParse({
            ...row,
            joinedAt: joinedAt.toISOString(),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['joinedAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(ProjectMemberResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(ProjectMemberResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(ProjectMemberResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(ProjectMemberResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(ProjectMemberResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(ProjectMemberResponseSchema.shape.projectId.meta()).toEqual({
            description: 'Identifier of the project the member belongs to',
            example: expect.any(String),
        });
        expect(ProjectMemberResponseSchema.shape.userId.meta()).toEqual({
            description: 'Identifier of the member user',
            example: expect.any(String),
        });
        expect(ProjectMemberResponseSchema.shape.user.meta()).toEqual({
            description: 'Embedded user of this project member',
            example: {
                id: expect.any(String),
                email: expect.any(String),
                createdAt: expect.any(Date),
                createdBy: expect.any(String),
                updatedAt: expect.any(Date),
                updatedBy: expect.any(String),
                deletedAt: expect.any(Date),
                deletedBy: expect.any(String),
                name: expect.any(String),
                username: expect.any(String),
                photo: {
                    bucket: expect.any(String),
                    key: expect.any(String),
                    cdnUrl: expect.any(String),
                    completedUrl: expect.any(String),
                    mime: 'image/jpeg',
                    extension: 'jpg',
                    access: EnumAwsS3Accessibility.public,
                    size: 1024,
                },
            },
        });
        expect(ProjectMemberResponseSchema.shape.role.meta()).toEqual({
            description: 'Project role of the member',
            example: EnumProjectMemberRole.member,
        });
        expect(ProjectMemberResponseSchema.shape.joinedAt.meta()).toEqual({
            description: 'When the user joined the project',
            example: expect.any(Date),
        });
    });
});
