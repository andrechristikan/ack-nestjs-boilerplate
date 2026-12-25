import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { TermPolicyContentSchema } from '@modules/term-policy/dtos/term-policy.content.dto';

describe('TermPolicyContentSchema', () => {
    const row = {
        bucket: 'sample-bucket',
        key: 'term-policies/privacy/v1/en.hbs',
        cdnUrl: 'https://cdn.example.com/en.hbs',
        completedUrl: 'https://cdn.example.com/en.hbs',
        mime: 'text/plain',
        extension: 'hbs',
        access: EnumAwsS3Accessibility.public,
        size: 1024,
        language: EnumMessageLanguage.en,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = TermPolicyContentSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null cdnUrl', () => {
        const result = TermPolicyContentSchema.parse({
            ...row,
            cdnUrl: null,
        });

        expect(result).toEqual({ ...row, cdnUrl: null });
    });

    it('strips an undeclared key', () => {
        const result = TermPolicyContentSchema.parse({
            ...row,
            data: 'stream',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(TermPolicyContentSchema.shape.bucket.meta()).toEqual({
            description: 'S3 bucket name',
            example: expect.any(String),
        });
        expect(TermPolicyContentSchema.shape.key.meta()).toEqual({
            description: 'S3 object key/path',
            example: expect.any(String),
        });
        expect(TermPolicyContentSchema.shape.cdnUrl.meta()).toEqual({
            description: 'CDN URL for the object',
            example: expect.any(String),
        });
        expect(TermPolicyContentSchema.shape.completedUrl.meta()).toEqual({
            description: 'Complete URL to access the object',
            example: expect.any(String),
        });
        expect(TermPolicyContentSchema.shape.mime.meta()).toEqual({
            description: 'MIME type of the object',
            example: 'image/jpeg',
        });
        expect(TermPolicyContentSchema.shape.extension.meta()).toEqual({
            description: 'File extension',
            example: 'jpg',
        });
        expect(TermPolicyContentSchema.shape.access.meta()).toEqual({
            description: 'Access level for the S3 object',
            example: 'public',
        });
        expect(TermPolicyContentSchema.shape.size.meta()).toEqual({
            description: 'Size of the object in bytes',
            example: 1024,
        });
        expect(TermPolicyContentSchema.shape.language.meta()).toEqual({
            description: 'Language of the term document',
            example: 'en',
        });
    });
});
