import { Module } from '@nestjs/common';
import { AwsS3Service } from '@common/aws/services/aws.s3.service';
import { AwsSesService } from '@common/aws/services/aws.ses.service';
import { AwsSnsService } from '@common/aws/services/aws.sns.service';

@Module({
    controllers: [],
    providers: [AwsS3Service, AwsSesService, AwsSnsService],
    exports: [AwsS3Service, AwsSesService, AwsSnsService],
    imports: [],
})
export class AwsModule {}
