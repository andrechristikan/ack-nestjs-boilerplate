import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { TermPolicyContentSchema } from '@modules/term-policy/dtos/term-policy.content.dto';

describe('TermPolicyContentSchema', () => {
    const row = {
        key: 'term-policies/privacy/v1/en/asset.hbs',
        language: EnumMessageLanguage.en,
        visibility: EnumStorageVisibility.public,
        contentType: 'text/plain',
        url: 'https://cdn.example.com/en.hbs',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = TermPolicyContentSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null URL', () => {
        expect(
            TermPolicyContentSchema.safeParse({ ...row, url: null }).success
        ).toBe(true);
    });

    it('strips an undeclared key', () => {
        const result = TermPolicyContentSchema.parse({
            ...row,
            data: 'stream',
        });

        expect(result).toEqual(row);
    });
});
