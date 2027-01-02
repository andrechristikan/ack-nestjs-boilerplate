import {
    AwsOptionalEnvSesIdentityArnSchema,
    AwsSesIdentityArnSchema,
} from '@common/aws/validations/aws.ses-identity-arn.validation';

describe('aws.ses-identity-arn.validation', () => {
    describe('AwsSesIdentityArnSchema', () => {
        it('parses an SES identity ARN for a domain', () => {
            const arn =
                'arn:aws:ses:us-east-1:123456789012:identity/example.com';

            expect(AwsSesIdentityArnSchema.parse(arn)).toBe(arn);
        });

        it('parses an SES identity ARN for an email address in a non-default partition', () => {
            const arn =
                'arn:aws-us-gov:ses:us-gov-west-1:123456789012:identity/noreply@example.com';

            expect(AwsSesIdentityArnSchema.parse(arn)).toBe(arn);
        });

        it.each([
            'arn:aws:iam::123456789012:user/ses',
            'arn:aws:ses:us-east-1:123456789012:configuration-set/default',
            'arn:aws:ses:us-east-1:1:identity/example.com',
            'arn:aws:ses:us-east-1:123456789012:identity/',
            'example.com',
        ])('rejects %s', arn => {
            expect(
                AwsSesIdentityArnSchema.safeParse(arn).error?.issues
            ).toEqual([
                expect.objectContaining({ path: [], code: 'invalid_format' }),
            ]);
        });
    });

    describe('AwsOptionalEnvSesIdentityArnSchema', () => {
        it('parses an empty string to null', () => {
            expect(AwsOptionalEnvSesIdentityArnSchema.parse('')).toBeNull();
        });

        it('parses an SES identity ARN', () => {
            const arn =
                'arn:aws:ses:us-east-1:123456789012:identity/example.com';

            expect(AwsOptionalEnvSesIdentityArnSchema.parse(arn)).toBe(arn);
        });

        it('rejects a value that is not an SES identity ARN', () => {
            expect(
                AwsOptionalEnvSesIdentityArnSchema.safeParse('example.com')
                    .error?.issues
            ).toEqual([
                expect.objectContaining({ path: [], code: 'invalid_format' }),
            ]);
        });
    });
});
