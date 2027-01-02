import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { TermPolicyContentRequestSchema } from '@modules/term-policy/dtos/request/term-policy.content.request.dto';

describe('TermPolicyContentRequestSchema', () => {
    const payload = {
        language: EnumMessageLanguage.en,
        key: 'term-policies/privacy/v1/en/asset.hbs',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = TermPolicyContentRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('rejects an undeclared key', () => {
        const result = TermPolicyContentRequestSchema.safeParse({
            ...payload,
            type: 'privacy',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('rejects a size the request states', () => {
        const result = TermPolicyContentRequestSchema.safeParse({
            ...payload,
            size: 1024,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('rejects a key failing the object-key pattern', () => {
        const result = TermPolicyContentRequestSchema.safeParse({
            ...payload,
            key: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['key'], code: 'too_small' }),
            expect.objectContaining({ path: ['key'], code: 'invalid_format' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(TermPolicyContentRequestSchema.shape.language.meta()).toEqual({
            description: 'Language of the term document',
            example: 'en',
        });
        expect(TermPolicyContentRequestSchema.shape.key.meta()).toEqual({
            description: 'Key of the term document in storage',
            example:
                'term-policies/privacy/v1/en/0199a7a4-8f2d-7a10-b3c5-1d2e3f4a5b6c.hbs',
        });
    });
});
