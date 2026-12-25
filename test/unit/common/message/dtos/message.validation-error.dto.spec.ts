import { MessageValidationErrorSchema } from '@common/message/dtos/message.validation-error.dto';

describe('MessageValidationErrorSchema', () => {
    const payload = {
        key: 'tooSmall',
        property: 'email',
        message: 'email is below the minimum allowed.',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = MessageValidationErrorSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = MessageValidationErrorSchema.parse({
            ...payload,
            extra: 'x',
        });

        expect(result).toEqual(payload);
    });

    it('rejects a payload missing a required field', () => {
        const result = MessageValidationErrorSchema.safeParse({
            key: 'tooSmall',
            property: 'email',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['message'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(MessageValidationErrorSchema.shape.key.meta()).toEqual({
            description: 'Zod issue code of the failure',
            example: 'tooSmall',
        });
        expect(MessageValidationErrorSchema.shape.property.meta()).toEqual({
            description:
                'Dot-separated path of the request field that failed validation',
            example: 'email',
        });
        expect(MessageValidationErrorSchema.shape.message.meta()).toEqual({
            description: 'Localized explanation of the failure',
            example: 'email is below the minimum allowed.',
        });
    });
});
