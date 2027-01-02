import { MessageValidationImportErrorSchema } from '@common/message/dtos/message.validation-import-error.dto';

describe('MessageValidationImportErrorSchema', () => {
    const payload = {
        row: 3,
        errors: [
            {
                key: 'tooSmall',
                property: 'email',
                message: 'email is below the minimum allowed.',
            },
        ],
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = MessageValidationImportErrorSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = MessageValidationImportErrorSchema.parse({
            ...payload,
            extra: 'x',
        });

        expect(result).toEqual(payload);
    });

    it('rejects a payload missing a required field', () => {
        const result = MessageValidationImportErrorSchema.safeParse({ row: 3 });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['errors'], code: 'invalid_type' }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(MessageValidationImportErrorSchema.shape.row.meta()).toEqual({
            description: 'Row of the imported file the errors belong to',
            example: 3,
        });
        expect(MessageValidationImportErrorSchema.shape.errors.meta()).toEqual({
            description: 'Failed validation issues found on that row',
            example: [
                {
                    key: 'tooSmall',
                    property: 'email',
                    message: 'email is below the minimum allowed.',
                },
            ],
        });
    });
});
