import { EnumTermPolicyType } from '@generated/prisma-client/client';
import { TermPolicyPendingResponseSchema } from '@modules/term-policy/dtos/response/term-policy.pending.response.dto';

describe('TermPolicyPendingResponseSchema', () => {
    const ref = {
        id: 'term-policy-1',
        type: EnumTermPolicyType.privacy,
        version: 2,
    };

    it('parses pending refs into exactly the declared fields', () => {
        const result = TermPolicyPendingResponseSchema.parse({
            termPolicies: [{ ...ref, status: 'published' }],
        });

        expect(result).toEqual({ termPolicies: [ref] });
    });

    it('parses an empty list', () => {
        const result = TermPolicyPendingResponseSchema.parse({
            termPolicies: [],
        });

        expect(result.termPolicies).toEqual([]);
    });

    it('rejects an unknown type', () => {
        const result = TermPolicyPendingResponseSchema.safeParse({
            termPolicies: [{ ...ref, type: 'unknown' }],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['termPolicies', 0, 'type'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(
            TermPolicyPendingResponseSchema.shape.termPolicies.meta()
        ).toEqual({
            description:
                'Latest published required terms or policies the user has not accepted',
        });
        expect(
            TermPolicyPendingResponseSchema.shape.termPolicies.element.shape.id.meta()
        ).toEqual({
            description: 'Identifier of the terms or policy',
            example: expect.any(String),
        });
        expect(
            TermPolicyPendingResponseSchema.shape.termPolicies.element.shape.type.meta()
        ).toEqual({
            description: 'Type of the terms or policy',
            example: 'privacy',
        });
        expect(
            TermPolicyPendingResponseSchema.shape.termPolicies.element.shape.version.meta()
        ).toEqual({
            description: 'Version of the terms or policy',
            example: 1,
        });
    });
});
