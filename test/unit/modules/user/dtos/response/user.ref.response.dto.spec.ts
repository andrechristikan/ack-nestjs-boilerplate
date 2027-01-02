import { UserRefResponseSchema } from '@modules/user/dtos/response/user.ref.response.dto';

describe('UserRefResponseSchema', () => {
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
        photo: null,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = UserRefResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = UserRefResponseSchema.parse({
            ...row,
            email: 'john.doe@example.com',
            unexpected: 'value',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(UserRefResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(UserRefResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(UserRefResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(UserRefResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(UserRefResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(UserRefResponseSchema.shape.deletedAt.meta()).toEqual({
            description: 'Date delete at',
            example: expect.any(Date),
        });
        expect(UserRefResponseSchema.shape.deletedBy.meta()).toEqual({
            description: 'Delete by',
            example: expect.any(String),
        });
        expect(UserRefResponseSchema.shape.name.meta()).toEqual({
            description: 'Display name of the user',
            example: expect.any(String),
        });
        expect(UserRefResponseSchema.shape.username.meta()).toEqual({
            description: 'Unique username of the user',
            example: expect.any(String),
        });
        expect(UserRefResponseSchema.shape.photo.meta()).toEqual({
            description: 'Profile photo stored in object storage',
        });
    });
});
