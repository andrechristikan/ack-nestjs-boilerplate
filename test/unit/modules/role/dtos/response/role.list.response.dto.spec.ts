import { EnumRoleType } from '@generated/prisma-client/client';
import { RoleListResponseSchema } from '@modules/role/dtos/response/role.list.response.dto';

describe('RoleListResponseSchema', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    const row = {
        id: 'role-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt,
        updatedBy: 'user-1',
        name: 'manager',
        type: EnumRoleType.admin,
        policies: 3,
    };

    it('parses a row into exactly the declared fields, policies as a count', () => {
        const result = RoleListResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips description and any other undeclared key', () => {
        const result = RoleListResponseSchema.parse({
            ...row,
            description: 'Team lead role',
        });

        expect(result).toEqual(row);
    });

    it('rejects a non-number policies count', () => {
        const result = RoleListResponseSchema.safeParse({
            ...row,
            policies: [],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['policies'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(RoleListResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(RoleListResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(RoleListResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(RoleListResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(RoleListResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(RoleListResponseSchema.shape.name.meta()).toEqual({
            description: 'Name of role',
            example: expect.any(String),
        });
        expect(RoleListResponseSchema.shape.type.meta()).toEqual({
            description: 'Representative for role type',
            example: EnumRoleType.admin,
        });
        expect(RoleListResponseSchema.shape.policies.meta()).toEqual({
            description: 'count of policies',
            example: 3,
        });
    });
});
