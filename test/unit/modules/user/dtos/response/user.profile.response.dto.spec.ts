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
import { UserProfileResponseSchema } from '@modules/user/dtos/response/user.profile.response.dto';

describe('UserProfileResponseSchema', () => {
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

    const country = {
        id: 'country-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        name: 'Indonesia',
        alpha2Code: 'ID',
        alpha3Code: 'IDN',
        phoneCode: ['62'],
        continent: 'Asia',
        timezone: 'Asia/Jakarta',
    };

    const mobileNumber = {
        id: 'mobile-number-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        number: '81234567890',
        phoneCode: '62',
        country,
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
        photo: null,
        country,
        mobileNumbers: [mobileNumber],
    };

    it('parses a row into exactly the declared fields', () => {
        const result = UserProfileResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses an empty mobileNumbers list', () => {
        const emptyRow = { ...row, mobileNumbers: [] };

        const result = UserProfileResponseSchema.parse(emptyRow);

        expect(result).toEqual(emptyRow);
    });

    it('strips an undeclared key', () => {
        const result = UserProfileResponseSchema.parse({
            ...row,
            password: 'hashed-password',
        });

        expect(result).toEqual(row);
        expect(result).not.toHaveProperty('password');
    });

    it('strips the mfa key', () => {
        const result = UserProfileResponseSchema.parse({
            ...row,
            mfa: {
                id: 'mfa-1',
                userId: 'user-1',
                backupCodes: ['encrypted-backup-code'],
                attempt: 0,
                lockedUntil: null,
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
                createdBy: 'user-1',
                updatedAt: new Date('2026-01-02T00:00:00.000Z'),
                updatedBy: 'user-1',
            },
        });

        expect(result).toEqual(row);
        expect(result).not.toHaveProperty('mfa');
    });

    it('declares the description and example of every field', () => {
        expect(UserProfileResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.username.meta()).toEqual({
            description: 'Unique username of the user',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.isVerified.meta()).toEqual({
            description: 'Whether the user email is verified',
            example: true,
        });
        expect(UserProfileResponseSchema.shape.verifiedAt.meta()).toEqual({
            description: 'When the user email was verified',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.email.meta()).toEqual({
            description: 'Email address of the user',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.roleId.meta()).toEqual({
            description: 'Identifier of the role assigned to the user',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.role.meta()).toEqual({
            description: 'Role assigned to the user',
        });
        expect(UserProfileResponseSchema.shape.passwordExpired.meta()).toEqual({
            description: 'When the current password expires',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.passwordCreated.meta()).toEqual({
            description: 'When the current password was created',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.passwordAttempt.meta()).toEqual({
            description: 'Count of consecutive failed password attempts',
            example: 0,
        });
        expect(UserProfileResponseSchema.shape.signUpAt.meta()).toEqual({
            description: 'When the user signed up',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.signUpFrom.meta()).toEqual({
            description: 'Channel the user signed up from',
            example: 'admin',
        });
        expect(UserProfileResponseSchema.shape.signUpWith.meta()).toEqual({
            description: 'Credential method the user signed up with',
            example: 'credential',
        });
        expect(UserProfileResponseSchema.shape.status.meta()).toEqual({
            description: 'Account status of the user',
            example: 'active',
        });
        expect(UserProfileResponseSchema.shape.countryId.meta()).toEqual({
            description: 'Identifier of the user country',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.gender.meta()).toEqual({
            description: 'Gender of the user',
            example: 'male',
        });
        expect(UserProfileResponseSchema.shape.lastLoginAt.meta()).toEqual({
            description: 'Last login time of user',
            example: expect.any(Date),
        });
        expect(UserProfileResponseSchema.shape.lastIpAddress.meta()).toEqual({
            description: 'Last IP Address of user',
            example: expect.any(String),
        });
        expect(UserProfileResponseSchema.shape.lastLoginFrom.meta()).toEqual({
            description: 'Channel of the last login',
            example: 'website',
        });
        expect(UserProfileResponseSchema.shape.lastLoginWith.meta()).toEqual({
            description: 'Credential method of the last login',
            example: 'credential',
        });
        expect(UserProfileResponseSchema.shape.photo.meta()).toEqual({
            description: 'Profile photo stored in object storage',
        });
        expect(UserProfileResponseSchema.shape.country.meta()).toEqual({
            description: 'Country of the user',
        });
        expect(UserProfileResponseSchema.shape.mobileNumbers.meta()).toEqual({
            description: 'Mobile numbers registered to the user',
            example: [],
        });
    });
});
