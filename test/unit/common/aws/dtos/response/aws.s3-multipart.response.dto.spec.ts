import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { AwsS3MultipartResponseSchema } from '@common/aws/dtos/response/aws.s3-multipart.response.dto';

describe('AwsS3MultipartResponseSchema', () => {
    const row = {
        bucket: 'sample-bucket',
        key: 'users/avatar.jpg',
        cdnUrl: 'https://cdn.example.com/users/avatar.jpg',
        completedUrl: 'https://bucket.example.com/users/avatar.jpg',
        mime: 'image/jpeg',
        extension: 'jpg',
        access: EnumAwsS3Accessibility.public,
        size: 1024,
        uploadId: 'sample-upload-id',
        lastPartNumber: 1,
        maxPartNumber: 200,
        parts: [{ eTag: 'ABCDEFGHIJ', partNumber: 1, size: 1024 }],
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AwsS3MultipartResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses an empty parts array', () => {
        const result = AwsS3MultipartResponseSchema.parse({
            ...row,
            parts: [],
        });

        expect(result.parts).toEqual([]);
    });

    it('strips an undeclared key', () => {
        const result = AwsS3MultipartResponseSchema.parse({
            ...row,
            data: Buffer.from('leak'),
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AwsS3MultipartResponseSchema.shape.bucket.meta()).toEqual({
            description: 'S3 bucket name',
            example: expect.any(String),
        });
        expect(AwsS3MultipartResponseSchema.shape.key.meta()).toEqual({
            description: 'S3 object key/path',
            example: expect.any(String),
        });
        expect(AwsS3MultipartResponseSchema.shape.cdnUrl.meta()).toEqual({
            description: 'CDN URL for the object',
            example: expect.any(String),
        });
        expect(AwsS3MultipartResponseSchema.shape.completedUrl.meta()).toEqual({
            description: 'Complete URL to access the object',
            example: expect.any(String),
        });
        expect(AwsS3MultipartResponseSchema.shape.mime.meta()).toEqual({
            description: 'MIME type of the object',
            example: 'image/jpeg',
        });
        expect(AwsS3MultipartResponseSchema.shape.extension.meta()).toEqual({
            description: 'File extension',
            example: 'jpg',
        });
        expect(AwsS3MultipartResponseSchema.shape.access.meta()).toEqual({
            description: 'Access level for the S3 object',
            example: EnumAwsS3Accessibility.public,
        });
        expect(AwsS3MultipartResponseSchema.shape.size.meta()).toEqual({
            description: 'Size of the object in bytes',
            example: 1024,
        });
        expect(AwsS3MultipartResponseSchema.shape.uploadId.meta()).toEqual({
            description: 'Upload id from aws after init multipart',
            example: expect.any(String),
        });
        expect(
            AwsS3MultipartResponseSchema.shape.lastPartNumber.meta()
        ).toEqual({
            description: 'Last part number uploaded',
            example: 1,
        });
        expect(AwsS3MultipartResponseSchema.shape.maxPartNumber.meta()).toEqual(
            {
                description: 'Max part number, or length of the chunk',
                example: 200,
            }
        );
        expect(AwsS3MultipartResponseSchema.shape.parts.meta()).toEqual({
            description: 'Uploaded parts of the multipart object',
            example: [],
        });
    });
});
