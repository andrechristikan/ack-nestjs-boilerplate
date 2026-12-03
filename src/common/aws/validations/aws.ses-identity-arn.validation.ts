import { AwsSesIdentityArnRegex } from '@common/aws/constants/aws.constant';
import { RequestOptionalEnvSchema } from '@common/request/validations/request.optional-env.validation';
import { z } from 'zod';

/** @public */
export const AwsSesIdentityArnSchema = z
    .string()
    .regex(AwsSesIdentityArnRegex)
    .meta({
        description: 'AWS SES identity ARN',
        example: 'arn:aws:ses:us-east-1:123456789012:identity/example.com',
    });

/** @public */
export const AwsOptionalEnvSesIdentityArnSchema = RequestOptionalEnvSchema.pipe(
    AwsSesIdentityArnSchema.nullable()
);
