import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { TermPolicyContentSchema } from '@modules/term-policy/dtos/term-policy.content.dto';

describe('TermPolicyContentSchema', () => {
    const row = {
        key: 'term-policies/privacy/v1/en/asset.hbs',
        language: EnumMessageLanguage.en,
        contentType: 'text/plain',
        size: 1024,
        url: 'https://cdn.example.com/en.hbs',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = TermPolicyContentSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null URL', () => {
        const result = TermPolicyContentSchema.parse({ ...row, url: null });

        expect(result).toEqual({ ...row, url: null });
    });

    it('strips an undeclared key', () => {
        const result = TermPolicyContentSchema.parse({
            ...row,
            data: 'stream',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(TermPolicyContentSchema.shape.key.meta()).toEqual({
            description: 'Object key of the stored asset',
            example: expect.any(String),
        });
        expect(TermPolicyContentSchema.shape.contentType.meta()).toEqual({
            description: 'Content type the object is stored with',
            example: 'image/jpeg',
        });
        expect(TermPolicyContentSchema.shape.size.meta()).toEqual({
            description: 'Size of the stored object in bytes',
            example: 48213,
        });
        expect(TermPolicyContentSchema.shape.url.meta()).toEqual({
            description:
                'Public URL of a public asset; null for a private asset, which is delivered through a signed download',
            example: expect.any(String),
        });
        expect(TermPolicyContentSchema.shape.language.meta()).toEqual({
            description: 'Language of the term document',
            example: 'en',
        });
    });
});
