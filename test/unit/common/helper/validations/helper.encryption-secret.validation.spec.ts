import { HelperEncryptionSecretSchema } from '@common/helper/validations/helper.encryption-secret.validation';

describe('HelperEncryptionSecretSchema', () => {
    it('parses exactly 64 base64url characters', () => {
        const secret = 'A'.repeat(64);

        expect(HelperEncryptionSecretSchema.parse(secret)).toBe(secret);
    });

    it('rejects a value shorter than 64 characters', () => {
        const result = HelperEncryptionSecretSchema.safeParse('A'.repeat(63));

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'too_small' }),
        ]);
    });

    it('rejects a value carrying a non-base64url character', () => {
        const result = HelperEncryptionSecretSchema.safeParse(
            `${'A'.repeat(63)}+`
        );

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_format' }),
        ]);
    });
});
