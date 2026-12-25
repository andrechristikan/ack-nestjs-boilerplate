import { AwsS3PresignPartResponseSchema } from '@common/aws/dtos/response/aws.s3-presign-part.response.dto';

describe('AwsS3PresignPartResponseSchema', () => {
    const row = {
        key: 'users/avatar.jpg',
        mime: 'image/jpeg',
        extension: 'jpg',
        presignUrl: 'https://bucket.example.com/users/avatar.jpg?signature=abc',
        expiresInSeconds: 1800,
        partNumber: 1,
        size: 1024,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AwsS3PresignPartResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AwsS3PresignPartResponseSchema.parse({
            ...row,
            uploadId: 'upload-1',
        });

        expect(result).toEqual(row);
    });

    it('strips the stale expiredInSeconds key', () => {
        const result = AwsS3PresignPartResponseSchema.parse({
            ...row,
            expiredInSeconds: 1800,
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AwsS3PresignPartResponseSchema.shape.key.meta()).toEqual({
            description: 'S3 object key/path',
            example: expect.any(String),
        });
        expect(AwsS3PresignPartResponseSchema.shape.mime.meta()).toEqual({
            description:
                'MIME type of the object; an upload sends it, unchanged, as the Content-Type header of the PUT',
            example: 'image/jpeg',
        });
        expect(AwsS3PresignPartResponseSchema.shape.extension.meta()).toEqual({
            description: 'File extension',
            example: 'jpg',
        });
        expect(AwsS3PresignPartResponseSchema.shape.presignUrl.meta()).toEqual({
            description:
                'Presigned URL of the object in S3: a PUT on an upload route, a GET on a read route',
            example: expect.any(String),
        });
        expect(
            AwsS3PresignPartResponseSchema.shape.expiresInSeconds.meta()
        ).toEqual({
            description: 'Lifetime of the presigned URL in seconds',
            example: 1800,
        });
        expect(AwsS3PresignPartResponseSchema.shape.partNumber.meta()).toEqual({
            description: 'Part number in the multipart upload',
            example: 1,
        });
        expect(AwsS3PresignPartResponseSchema.shape.size.meta()).toEqual({
            description: 'Size of the part in bytes',
            example: 1024,
        });
    });
});
