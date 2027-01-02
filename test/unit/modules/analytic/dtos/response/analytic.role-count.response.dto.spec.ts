import { AnalyticRoleCountResponseSchema } from '@modules/analytic/dtos/response/analytic.role-count.response.dto';

describe('AnalyticRoleCountResponseSchema', () => {
    const row = { roles: [{ role: 'admin', count: 2 }] };

    it('parses a row into exactly the declared fields', () => {
        const result = AnalyticRoleCountResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AnalyticRoleCountResponseSchema.parse({
            ...row,
            userId: 'user-1',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AnalyticRoleCountResponseSchema.shape.roles.meta()).toEqual({
            description: 'One counted row per role of a fixed role enum',
        });
        expect(
            AnalyticRoleCountResponseSchema.shape.roles.element.shape.role.meta()
        ).toEqual({ description: 'Role the row counts', example: 'admin' });
        expect(
            AnalyticRoleCountResponseSchema.shape.roles.element.shape.count.meta()
        ).toEqual({
            description: 'Number of members holding the role',
            example: expect.any(Number),
        });
    });
});
