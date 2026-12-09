import { HttpStatus } from '@nestjs/common';
import { AppBaseException } from '@app/exceptions/app.base.exception';
import { EnumAwsStatusCodeError } from '@common/aws/enums/aws.status-code.enum';
import { AwsSnsNotConfiguredException } from '@common/aws/exceptions/aws.sns-not-configured.exception';

describe('AwsSnsNotConfiguredException', () => {
    describe('constructor', () => {
        it('declares the aws module contract for an unset SNS', () => {
            const exception = new AwsSnsNotConfiguredException();

            expect(exception).toBeInstanceOf(AppBaseException);
            expect(exception).toMatchObject({
                module: 'aws',
                statusCode: 51407,
                statusCodeKey: 'snsNotConfigured',
                httpStatus: HttpStatus.NOT_IMPLEMENTED,
                messagePath: 'aws.error.snsNotConfigured',
            });
            expect(exception.statusCode).toBe(
                EnumAwsStatusCodeError.snsNotConfigured
            );
        });
    });
});
