import { AwsS3PresignResponseSchema } from '@common/aws/dtos/response/aws.s3-presign.response.dto';

describe('AwsS3PresignResponseSchema', () => {
    const row = {
        key: 'users/avatar.jpg',
        mime: 'image/jpeg',
        extension: 'jpg',
        presignUrl: 'https://bucket.example.com/users/avatar.jpg?signature=abc',
        expiresInSeconds: 1800,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AwsS3PresignResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AwsS3PresignResponseSchema.parse({
            ...row,
            bucket: 'sample-bucket',
        });

        expect(result).toEqual(row);
    });

    it('strips the stale expiredInSeconds key', () => {
        const result = AwsS3PresignResponseSchema.parse({
            ...row,
            expiredInSeconds: 1800,
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AwsS3PresignResponseSchema.shape.key.meta()).toEqual({
            description: 'S3 object key/path',
            example: expect.any(String),
        });
        expect(AwsS3PresignResponseSchema.shape.mime.meta()).toEqual({
            description:
                'MIME type of the object; an upload sends it, unchanged, as the Content-Type header of the PUT',
            example: 'image/jpeg',
        });
        expect(AwsS3PresignResponseSchema.shape.extension.meta()).toEqual({
            description: 'File extension',
            example: 'jpg',
        });
        expect(AwsS3PresignResponseSchema.shape.presignUrl.meta()).toEqual({
            description:
                'Presigned URL of the object in S3: a PUT on an upload route, a GET on a read route',
            example: expect.any(String),
        });
        expect(
            AwsS3PresignResponseSchema.shape.expiresInSeconds.meta()
        ).toEqual({
            description: 'Lifetime of the presigned URL in seconds',
            example: 1800,
        });
    });
});
