import { AwsS3BucketArnRegex } from '@common/aws/constants/aws.constant';
import { z } from 'zod';

/** @public */
export const AwsS3BucketArnSchema = z.string().regex(AwsS3BucketArnRegex).meta({
    description: 'AWS S3 bucket ARN',
    example: 'arn:aws:s3:::example-bucket',
});
