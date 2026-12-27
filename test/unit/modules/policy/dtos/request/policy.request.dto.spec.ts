import {
    EnumPolicyAction,
    EnumPolicySubject,
} from '@generated/prisma-client/client';
import { PolicyRequestSchema } from '@modules/policy/dtos/request/policy.request.dto';

describe('PolicyRequestSchema', () => {
    const payload = {
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.manage],
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = PolicyRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('rejects an undeclared key', () => {
        const result = PolicyRequestSchema.safeParse({
            ...payload,
            id: 'policy-1',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('rejects an empty action list', () => {
        const result = PolicyRequestSchema.safeParse({
            ...payload,
            action: [],
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['action'], code: 'too_small' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(PolicyRequestSchema.shape.subject.meta()).toEqual({
            description: 'Policy subject',
            example: EnumPolicySubject.user,
        });
        expect(PolicyRequestSchema.shape.action.meta()).toEqual({
            description:
                'Policy action base on subject, at most one per policy action',
            default: [EnumPolicyAction.manage],
            example: [EnumPolicyAction.manage],
        });
    });
});
