import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
    EnumUserGender,
    EnumUserLoginFrom,
    EnumUserLoginWith,
    EnumUserSignUpFrom,
    EnumUserSignUpWith,
    EnumUserStatus,
} from '@generated/prisma-client/client';
import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { UserSchema } from '@modules/user/dtos/user.dto';

describe('UserSchema', () => {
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

    const photo = {
        bucket: 'user-bucket',
        key: 'users/user-1/profile/photo.jpg',
        cdnUrl: 'https://cdn.example.com/photo.jpg',
        completedUrl: 'https://cdn.example.com/photo.jpg',
        mime: 'image/jpeg',
        extension: 'jpg',
        access: EnumAwsS3Accessibility.public,
        size: 1024,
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
        username: 'john_doe',
        isVerified: true,
        verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        email: 'john.doe@example.com',
        roleId: 'role-1',
        role,
        passwordExpired: new Date('2026-06-01T00:00:00.000Z'),
        passwordCreated: new Date('2026-01-01T00:00:00.000Z'),
        passwordAttempt: 0,
        signUpAt: new Date('2026-01-01T00:00:00.000Z'),
        signUpFrom: EnumUserSignUpFrom.website,
        signUpWith: EnumUserSignUpWith.credential,
        status: EnumUserStatus.active,
        countryId: 'country-1',
        gender: EnumUserGender.male,
        lastLoginAt: new Date('2026-02-01T00:00:00.000Z'),
        lastIpAddress: '127.0.0.1',
        lastLoginFrom: EnumUserLoginFrom.website,
        lastLoginWith: EnumUserLoginWith.credential,
        photo,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = UserSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses every nullable field as null', () => {
        const nullRow = {
            ...row,
            name: null,
            verifiedAt: null,
            passwordExpired: null,
            passwordCreated: null,
            gender: null,
            lastLoginAt: null,
            lastIpAddress: null,
            lastLoginFrom: null,
            lastLoginWith: null,
            photo: null,
        };

        const result = UserSchema.parse(nullRow);

        expect(result).toEqual(nullRow);
    });

    it('rejects a null passwordAttempt', () => {
        const result = UserSchema.safeParse({ ...row, passwordAttempt: null });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['passwordAttempt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects a status outside EnumUserStatus', () => {
        const result = UserSchema.safeParse({
            ...row,
            status: 'unknownStatus',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['status'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('strips the mfa key', () => {
        const result = UserSchema.parse({ ...row, mfa: null });

        expect(result).toEqual(row);
        expect(result).not.toHaveProperty('mfa');
    });

    it('strips an undeclared key', () => {
        const result = UserSchema.parse({
            ...row,
            password: 'hashed-password',
        });

        expect(result).toEqual(row);
        expect(result).not.toHaveProperty('password');
    });

    it('returns the photo size', () => {
        const result = UserSchema.parse(row);

        expect(result).toEqual(row);
        expect(result.photo?.size).toBe(1024);
    });

    it('declares the description and example of every field', () => {
        expect(UserSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(UserSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(UserSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(UserSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
        expect(UserSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user',
            example: expect.any(String),
        });
        expect(UserSchema.shape.username.meta()).toEqual({
            description: 'Unique username of the user',
            example: expect.any(String),
        });
        expect(UserSchema.shape.isVerified.meta()).toEqual({
            description: 'Whether the user email is verified',
            example: true,
        });
        expect(UserSchema.shape.verifiedAt.meta()).toEqual({
            description: 'When the user email was verified',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.email.meta()).toEqual({
            description: 'Email address of the user',
            example: expect.any(String),
        });
        expect(UserSchema.shape.roleId.meta()).toEqual({
            description: 'Identifier of the role assigned to the user',
            example: expect.any(String),
        });
        expect(UserSchema.shape.role.meta()).toEqual({
            description: 'Role assigned to the user',
        });
        expect(UserSchema.shape.passwordExpired.meta()).toEqual({
            description: 'When the current password expires',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.passwordCreated.meta()).toEqual({
            description: 'When the current password was created',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.passwordAttempt.meta()).toEqual({
            description: 'Count of consecutive failed password attempts',
            example: 0,
        });
        expect(UserSchema.shape.signUpAt.meta()).toEqual({
            description: 'When the user signed up',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.signUpFrom.meta()).toEqual({
            description: 'Channel the user signed up from',
            example: 'admin',
        });
        expect(UserSchema.shape.signUpWith.meta()).toEqual({
            description: 'Credential method the user signed up with',
            example: 'credential',
        });
        expect(UserSchema.shape.status.meta()).toEqual({
            description: 'Account status of the user',
            example: 'active',
        });
        expect(UserSchema.shape.countryId.meta()).toEqual({
            description: 'Identifier of the user country',
            example: expect.any(String),
        });
        expect(UserSchema.shape.gender.meta()).toEqual({
            description: 'Gender of the user',
            example: 'male',
        });
        expect(UserSchema.shape.lastLoginAt.meta()).toEqual({
            description: 'Last login time of user',
            example: expect.any(Date),
        });
        expect(UserSchema.shape.lastIpAddress.meta()).toEqual({
            description: 'Last IP Address of user',
            example: expect.any(String),
        });
        expect(UserSchema.shape.lastLoginFrom.meta()).toEqual({
            description: 'Channel of the last login',
            example: 'website',
        });
        expect(UserSchema.shape.lastLoginWith.meta()).toEqual({
            description: 'Credential method of the last login',
            example: 'credential',
        });
        expect(UserSchema.shape.photo.meta()).toEqual({
            description: 'Profile photo stored in S3',
        });
    });
});
