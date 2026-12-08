import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { MessageLanguageSchema } from '@common/message/validations/message.language.validation';

describe('MessageLanguageSchema', () => {
    it('parses a declared message language', () => {
        expect(MessageLanguageSchema.parse(EnumMessageLanguage.en)).toBe(
            EnumMessageLanguage.en
        );
    });

    it('rejects a value outside EnumMessageLanguage', () => {
        const result = MessageLanguageSchema.safeParse('fr');

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_value' }),
        ]);
    });
});
