import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
    EnumUserSignUpFrom,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import { UserListResponseSchema } from '@modules/user/dtos/response/user.list.response.dto';

describe('UserListResponseSchema', () => {
    const policy = {
        id: 'policy-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.manage],
    };

    const role = {
        id: 'role-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        name: 'Admin',
        description: 'Administrator role',
        type: EnumRoleType.admin,
        policies: [policy],
    };

    const row = {
        id: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        deletedAt: null,
        deletedBy: null,
        name: 'John Doe',
        username: 'johnSmith123',
        isVerified: true,
        verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        email: 'john.doe@example.com',
        roleId: 'role-1',
        role,
        status: EnumUserStatus.active,
        countryId: 'country-1',
        photo: null,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = UserListResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips password, sign-up, last-login, and gender detail', () => {
        const result = UserListResponseSchema.parse({
            ...row,
            password: 'hashed-password',
            passwordExpired: new Date('2026-06-01T00:00:00.000Z'),
            passwordCreated: new Date('2026-01-01T00:00:00.000Z'),
            passwordAttempt: 0,
            signUpAt: new Date('2026-01-01T00:00:00.000Z'),
            signUpFrom: EnumUserSignUpFrom.website,
            gender: null,
            lastLoginAt: null,
            lastIpAddress: null,
            lastLoginFrom: null,
            lastLoginWith: null,
            mfa: null,
        });

        expect(result).toEqual(row);
        expect(result).not.toHaveProperty('password');
        expect(result).not.toHaveProperty('mfa');
    });

    it('declares the description and example of every field', () => {
        expect(UserListResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(UserListResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(UserListResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(UserListResponseSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.username.meta()).toEqual({
            description: 'Unique username of the user',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.isVerified.meta()).toEqual({
            description: 'Whether the user email is verified',
            example: true,
        });
        expect(UserListResponseSchema.shape.verifiedAt.meta()).toEqual({
            description: 'When the user email was verified',
            example: expect.any(Date),
        });
        expect(UserListResponseSchema.shape.email.meta()).toEqual({
            description: 'Email address of the user',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.roleId.meta()).toEqual({
            description: 'Identifier of the role assigned to the user',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.role.meta()).toEqual({
            description: 'Role assigned to the user',
        });
        expect(UserListResponseSchema.shape.status.meta()).toEqual({
            description: 'Account status of the user',
            example: 'active',
        });
        expect(UserListResponseSchema.shape.countryId.meta()).toEqual({
            description: 'Identifier of the user country',
            example: expect.any(String),
        });
        expect(UserListResponseSchema.shape.photo.meta()).toEqual({
            description: 'Profile photo stored in object storage',
        });
    });
});
