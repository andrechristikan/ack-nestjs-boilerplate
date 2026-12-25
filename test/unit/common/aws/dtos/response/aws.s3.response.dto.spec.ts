import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { AwsS3ResponseSchema } from '@common/aws/dtos/response/aws.s3.response.dto';

describe('AwsS3ResponseSchema', () => {
    const row = {
        bucket: 'sample-bucket',
        key: 'users/avatar.jpg',
        cdnUrl: 'https://cdn.example.com/users/avatar.jpg',
        completedUrl: 'https://bucket.example.com/users/avatar.jpg',
        mime: 'image/jpeg',
        extension: 'jpg',
        access: EnumAwsS3Accessibility.public,
        size: 1024,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AwsS3ResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null cdnUrl', () => {
        const result = AwsS3ResponseSchema.parse({ ...row, cdnUrl: null });

        expect(result.cdnUrl).toBeNull();
    });

    it('strips an undeclared key', () => {
        const result = AwsS3ResponseSchema.parse({
            ...row,
            data: Buffer.from('leak'),
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AwsS3ResponseSchema.shape.bucket.meta()).toEqual({
            description: 'S3 bucket name',
            example: expect.any(String),
        });
        expect(AwsS3ResponseSchema.shape.key.meta()).toEqual({
            description: 'S3 object key/path',
            example: expect.any(String),
        });
        expect(AwsS3ResponseSchema.shape.cdnUrl.meta()).toEqual({
            description: 'CDN URL for the object',
            example: expect.any(String),
        });
        expect(AwsS3ResponseSchema.shape.completedUrl.meta()).toEqual({
            description: 'Complete URL to access the object',
            example: expect.any(String),
        });
        expect(AwsS3ResponseSchema.shape.mime.meta()).toEqual({
            description: 'MIME type of the object',
            example: 'image/jpeg',
        });
        expect(AwsS3ResponseSchema.shape.extension.meta()).toEqual({
            description: 'File extension',
            example: 'jpg',
        });
        expect(AwsS3ResponseSchema.shape.access.meta()).toEqual({
            description: 'Access level for the S3 object',
            example: EnumAwsS3Accessibility.public,
        });
        expect(AwsS3ResponseSchema.shape.size.meta()).toEqual({
            description: 'Size of the object in bytes',
            example: 1024,
        });
    });
});
