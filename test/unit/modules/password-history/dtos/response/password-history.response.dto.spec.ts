import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { EnumPasswordHistoryType } from '@generated/prisma-client/client';
import { PasswordHistoryResponseSchema } from '@modules/password-history/dtos/response/password-history.response.dto';

describe('PasswordHistoryResponseSchema', () => {
    const user = {
        id: '507f1f77bcf86cd799439011',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: '507f1f77bcf86cd799439011',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: '507f1f77bcf86cd799439011',
        deletedAt: null,
        deletedBy: null,
        name: 'Nadia Bloom',
        username: 'nadia',
        photo: {
            bucket: 'ASSETS',
            key: '/uploads/photo.jpg',
            cdnUrl: 'https://cdn.example.com/photo.jpg',
            completedUrl: 'https://s3.example.com/photo.jpg',
            mime: 'image/jpeg',
            extension: 'jpg',
            access: EnumAwsS3Accessibility.public,
            size: 1024,
        },
    };
    const row = {
        id: '507f1f77bcf86cd799439011',
        userId: '507f1f77bcf86cd799439011',
        user,
        type: EnumPasswordHistoryType.admin,
        expiredAt: new Date('2026-01-01T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: '507f1f77bcf86cd799439011',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = PasswordHistoryResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = PasswordHistoryResponseSchema.parse({
            ...row,
            extra: 'unexpected',
        });

        expect(result).toEqual(row);
    });

    it('omits updatedAt, updatedBy, deletedAt, and deletedBy even when present on the input', () => {
        const result = PasswordHistoryResponseSchema.parse({
            ...row,
            updatedAt: new Date('2026-01-01T00:00:00.000Z'),
            updatedBy: '507f1f77bcf86cd799439011',
            deletedAt: new Date('2026-01-01T00:00:00.000Z'),
            deletedBy: '507f1f77bcf86cd799439011',
        });

        expect(result).toEqual(row);
    });

    it('accepts a null photo on the embedded user', () => {
        const result = PasswordHistoryResponseSchema.parse({
            ...row,
            user: { ...user, photo: null },
        });

        expect(result).toEqual({ ...row, user: { ...user, photo: null } });
    });

    it('keeps the size on the embedded photo', () => {
        const result = PasswordHistoryResponseSchema.parse(row);

        expect(result).toEqual(row);
        expect(result.user.photo?.size).toBe(1024);
    });

    it('rejects a type outside EnumPasswordHistoryType', () => {
        const result = PasswordHistoryResponseSchema.safeParse({
            ...row,
            type: 'bogus',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['type'], code: 'invalid_value' }),
        ]);
    });

    it('strips the stored password hash even when present on the input', () => {
        const result = PasswordHistoryResponseSchema.parse({
            ...row,
            password: 'hashed-password-value',
        });

        expect(result).toEqual(row);
        expect(result).not.toHaveProperty('password');
    });

    it('declares the description and example of every field', () => {
        expect(PasswordHistoryResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(PasswordHistoryResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(PasswordHistoryResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(PasswordHistoryResponseSchema.shape.userId.meta()).toEqual({
            description:
                'Identifier of the user whose password history this is',
            example: expect.any(String),
        });
        expect(PasswordHistoryResponseSchema.shape.user.meta()).toEqual({
            description: 'Embedded user whose password history this is',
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
        expect(PasswordHistoryResponseSchema.shape.type.meta()).toEqual({
            description: 'How this password history entry was created',
            example: EnumPasswordHistoryType.admin,
        });
        expect(PasswordHistoryResponseSchema.shape.expiredAt.meta()).toEqual({
            description: 'When this password history entry expires',
            example: expect.any(Date),
        });
    });
});
