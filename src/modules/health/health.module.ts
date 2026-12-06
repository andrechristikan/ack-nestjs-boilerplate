import { AwsModule } from '@common/aws/aws.module';
import { FirebaseModule } from '@common/firebase/firebase.module';
import { EnumHealthQueue } from '@modules/health/enums/health.enum';
import { HealthQueueFactory } from '@modules/health/factories/health.queue.factory';
import { HealthAwsS3BucketIndicator } from '@modules/health/indicators/health.aws-s3-bucket.indicator';
import { HealthAwsSesIndicator } from '@modules/health/indicators/health.aws-ses.indicator';
import { HealthAwsSnsIndicator } from '@modules/health/indicators/health.aws-sns.indicator';
import { HealthDatabaseIndicator } from '@modules/health/indicators/health.database.indicator';
import { HealthFirebaseIndicator } from '@modules/health/indicators/health.firebase.indicator';
import { HealthGithubIndicator } from '@modules/health/indicators/health.github.indicator';
import { HealthGoogleIndicator } from '@modules/health/indicators/health.google.indicator';
import { HealthInstanceIndicator } from '@modules/health/indicators/health.instance.indicator';
import { HealthJwksIndicator } from '@modules/health/indicators/health.jwks.indicator';
import { HealthQueueIndicator } from '@modules/health/indicators/health.queue.indicator';
import { HealthRedisIndicator } from '@modules/health/indicators/health.redis.indicator';
import { HealthSentryIndicator } from '@modules/health/indicators/health.sentry.indicator';
import { HealthService } from '@modules/health/services/health.service';
import { HealthUtil } from '@modules/health/utils/health.util';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpClientModule } from '@nestjs/http-client';
import { TerminusModule } from '@nestjs/terminus';

@Module({
    controllers: [],
    providers: [
        HealthService,
        HealthUtil,
        HealthAwsS3BucketIndicator,
        HealthAwsSesIndicator,
        HealthAwsSnsIndicator,
        HealthDatabaseIndicator,
        HealthInstanceIndicator,
        HealthRedisIndicator,
        HealthSentryIndicator,
        HealthFirebaseIndicator,
        HealthGoogleIndicator,
        HealthGithubIndicator,
        HealthJwksIndicator,
        HealthQueueIndicator,
    ],
    exports: [HealthService, HealthUtil],
    imports: [
        AwsModule,
        FirebaseModule,
        BullModule.registerQueueAsync({
            name: EnumHealthQueue.health,
            useClass: HealthQueueFactory,
        }),
        HttpClientModule.registerAsync({
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => ({
                redirect: 'error',
                retry: false,
                timeout: configService.get<number>('health.jwksTimeoutInMs')!,
            }),
        }),
        TerminusModule.forRootAsync({
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => ({
                gracefulShutdownTimeoutMs: configService.get<number>(
                    'health.gracefulShutdownTimeoutInMs'
                )!,
            }),
        }),
    ],
})
export class HealthModule {}
