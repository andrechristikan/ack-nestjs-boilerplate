import { EnumTermPolicyType } from '@generated/prisma-client/client';
import { TermPolicyPendingResponseSchema } from '@modules/term-policy/dtos/response/term-policy.pending.response.dto';

describe('TermPolicyPendingResponseSchema', () => {
    const ref = {
        id: 'term-policy-1',
        type: EnumTermPolicyType.privacy,
        version: 2,
    };

    it('parses a row into exactly the declared fields, the sort fields stripped', () => {
        const result = TermPolicyPendingResponseSchema.parse({
            ...ref,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            publishedAt: new Date('2026-01-01T00:00:00.000Z'),
        });

        expect(result).toStrictEqual(ref);
    });

    it('rejects an unknown type', () => {
        const result = TermPolicyPendingResponseSchema.safeParse({
            ...ref,
            type: 'unknown',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['type'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(TermPolicyPendingResponseSchema.shape.id.meta()).toEqual({
            description: 'Identifier of the terms or policy',
            example: expect.any(String),
        });
        expect(TermPolicyPendingResponseSchema.shape.type.meta()).toEqual({
            description: 'Type of the terms or policy',
            example: 'privacy',
        });
        expect(TermPolicyPendingResponseSchema.shape.version.meta()).toEqual({
            description: 'Version of the terms or policy',
            example: 1,
        });
    });
});
