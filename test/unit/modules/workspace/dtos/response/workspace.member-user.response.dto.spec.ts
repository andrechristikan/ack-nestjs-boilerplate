import { WorkspaceMemberUserResponseSchema } from '@modules/workspace/dtos/response/workspace.member-user.response.dto';

describe('WorkspaceMemberUserResponseSchema', () => {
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
        const result = WorkspaceMemberUserResponseSchema.parse({
            ...row,
            unexpected: 'value',
        });

        expect(result).toEqual(row);
    });
});
