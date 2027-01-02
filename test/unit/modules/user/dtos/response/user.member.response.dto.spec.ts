import { UserMemberResponseSchema } from '@modules/user/dtos/response/user.member.response.dto';

describe('UserMemberResponseSchema', () => {
    const row = {
        id: 'user-1',
        email: 'jane@example.com',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        deletedAt: null,
        deletedBy: null,
        name: 'Jane Doe',
        username: 'jane',
        photo: null,
    };

    it('parses a member user including email and strips undeclared fields', () => {
        const result = UserMemberResponseSchema.parse({
            ...row,
            unexpected: 'value',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(UserMemberResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(UserMemberResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(UserMemberResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(UserMemberResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(UserMemberResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(UserMemberResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(UserMemberResponseSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
        expect(UserMemberResponseSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user',
            example: expect.any(String),
        });
        expect(UserMemberResponseSchema.shape.username.meta()).toEqual({
            description: 'Unique username of the user',
            example: expect.any(String),
        });
        expect(UserMemberResponseSchema.shape.photo.meta()).toEqual({
            description: 'Profile photo stored in object storage',
        });
        expect(UserMemberResponseSchema.shape.email.meta()).toEqual({
            description: 'Email address of the user',
            example: expect.any(String),
        });
    });
});
