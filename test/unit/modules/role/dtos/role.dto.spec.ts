import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
} from '@generated/prisma-client/client';
import { RoleSchema } from '@modules/role/dtos/role.dto';

describe('RoleSchema', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    const policy = {
        id: 'policy-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt,
        updatedBy: 'user-1',
        subject: EnumPolicySubject.role,
        action: [EnumPolicyAction.manage],
    };
    const row = {
        id: 'role-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt,
        updatedBy: 'user-1',
        name: 'manager',
        description: 'Team lead role',
        type: EnumRoleType.admin,
        policies: [policy],
    };

    it('parses a row into exactly the declared fields', () => {
        const result = RoleSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null description and an empty policies array', () => {
        const result = RoleSchema.parse({
            ...row,
            description: null,
            policies: [],
        });

        expect(result).toEqual({ ...row, description: null, policies: [] });
    });

    it('rejects a description over 500 characters', () => {
        const result = RoleSchema.safeParse({
            ...row,
            description: 'a'.repeat(501),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['description'], code: 'too_big' }),
        ]);
    });

    it('strips deletedAt, deletedBy, and any other undeclared key', () => {
        const result = RoleSchema.parse({
            ...row,
            deletedAt: null,
            deletedBy: null,
            secret: 'ignored',
        });

        expect(result).toEqual(row);
    });

    it('strips isImmutable from a stored role', () => {
        const result = RoleSchema.parse({ ...row, isImmutable: true });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(RoleSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(RoleSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(RoleSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(RoleSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(RoleSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(RoleSchema.shape.name.meta()).toEqual({
            description: 'Name of role',
            example: expect.any(String),
        });
        expect(RoleSchema.shape.description.meta()).toEqual({
            description: 'Description of role',
            example: expect.any(String),
        });
        expect(RoleSchema.shape.type.meta()).toEqual({
            description: 'Representative for role type',
            example: EnumRoleType.admin,
        });
        expect(RoleSchema.shape.policies.meta()).toEqual({
            description: 'Policies granted by this role',
            default: [],
            example: [],
        });
    });
});
