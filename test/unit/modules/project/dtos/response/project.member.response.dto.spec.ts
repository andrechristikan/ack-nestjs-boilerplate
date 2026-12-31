import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { EnumProjectMemberRole } from '@generated/prisma-client/client';
import { ProjectMemberResponseSchema } from '@modules/project/dtos/response/project.member.response.dto';

describe('ProjectMemberResponseSchema', () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    const updatedAt = new Date('2026-01-03T03:04:05.000Z');
    const joinedAt = new Date('2026-01-01T00:00:00.000Z');

    const user = {
        id: '019b0000-0000-7000-8000-000000000014',
        createdAt,
        createdBy: '019b0000-0000-7000-8000-000000000012',
        updatedAt,
        updatedBy: '019b0000-0000-7000-8000-000000000012',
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
        },
    };

    const row = {
        id: '019b0000-0000-7000-8000-000000000011',
        createdAt,
        createdBy: '019b0000-0000-7000-8000-000000000012',
        updatedAt,
        updatedBy: '019b0000-0000-7000-8000-000000000012',
        projectId: '019b0000-0000-7000-8000-000000000013',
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
            deletedBy: '019b0000-0000-7000-8000-000000000015',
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
});
