import { Module } from '@nestjs/common';
import { AwsSesService } from '@common/aws/services/aws.ses.service';

@Module({
    controllers: [],
    providers: [AwsSesService],
    exports: [AwsSesService],
    imports: [],
})
export class AwsModule {}
