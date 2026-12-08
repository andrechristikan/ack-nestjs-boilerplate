import { AwsS3BucketArnSchema } from '@common/aws/validations/aws.s3-bucket-arn.validation';

describe('AwsS3BucketArnSchema', () => {
    it.each([
        'arn:aws:s3:::ack-public',
        'arn:aws-cn:s3:::ack-public',
        'arn:aws-us-gov:s3:::my.bucket-1',
    ])('parses %s', arn => {
        expect(AwsS3BucketArnSchema.parse(arn)).toBe(arn);
    });

    it.each([
        'arn:aws:ses:us-east-1:123456789012:identity/example.com',
        'my-bucket',
        'arn:aws:s3:::',
        'arn:aws:s3:::My-Bucket',
        'arn:aws:s3:::my_bucket',
        'arn:aws:s3:::my-bucket/key',
        'arn:gcp:s3:::bucket',
    ])('rejects %s', arn => {
        expect(AwsS3BucketArnSchema.safeParse(arn).error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'invalid_format' }),
        ]);
    });
});
