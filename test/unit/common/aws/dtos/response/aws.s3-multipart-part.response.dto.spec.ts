import { AwsS3MultipartPartResponseSchema } from '@common/aws/dtos/response/aws.s3-multipart-part.response.dto';

describe('AwsS3MultipartPartResponseSchema', () => {
    const row = {
        eTag: 'ABCDEFGHIJ',
        partNumber: 1,
        size: 1024,
    };

    it('parses a row into exactly the declared fields', () => {
        const result = AwsS3MultipartPartResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('strips an undeclared key', () => {
        const result = AwsS3MultipartPartResponseSchema.parse({
            ...row,
            uploadId: 'upload-1',
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(AwsS3MultipartPartResponseSchema.shape.eTag.meta()).toEqual({
            description: 'ETag from aws after init multipart',
            example: expect.any(String),
        });
        expect(
            AwsS3MultipartPartResponseSchema.shape.partNumber.meta()
        ).toEqual({
            description: 'Part number in the multipart upload',
            example: 1,
        });
        expect(AwsS3MultipartPartResponseSchema.shape.size.meta()).toEqual({
            description: 'Size of the part in bytes',
            example: 1024,
        });
    });
});
