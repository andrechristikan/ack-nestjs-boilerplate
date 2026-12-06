import { StorageMainModule } from '@common/storage/storage.module';
import { Module } from '@nestjs/common';
import { MessageModule } from '@common/message/message.module';
import { HelperModule } from '@common/helper/helper.module';
import { RequestModule } from '@common/request/request.module';
import { ResponseModule } from '@common/response/response.module';
import configs from '@configs/index';
import { FileModule } from '@common/file/file.module';
import { AuthModule } from '@modules/auth/auth.module';
import { DatabaseModule } from '@common/database/database.module';
import { PaginationModule } from '@common/pagination/pagination.module';
import { ApiKeyModule } from '@modules/api-key/api-key.module';
import { RedisModule } from '@common/redis/redis.module';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@common/cache/cache.module';
import { LoggerModule } from '@common/logger/logger.module';
import { QueueModule } from '@common/queue/queue.module';
import { OutboxModule } from '@common/outbox/outbox.module';
import { TermPolicyModule } from '@modules/term-policy/term-policy.module';
import { SessionModule } from '@modules/session/session.module';
import { PolicyModule } from '@modules/policy/policy.module';
import { RoleModule } from '@modules/role/role.module';
import { FeatureFlagModule } from '@modules/feature-flag/feature-flag.module';
import { SentryModule } from '@common/sentry/sentry.module';
import { AppEnvSchema } from '@app/dtos/app.env.dto';

@Module({
    controllers: [],
    providers: [],
    exports: [],
    imports: [
        ConfigModule.forRoot({
            load: configs,
            isGlobal: true,
            cache: true,
            envFilePath: ['.env'],
            expandVariables: false,
            validationSchema: AppEnvSchema,
        }),
        MessageModule.forRoot(),
        SentryModule.forRoot(),
        RedisModule.forRoot(),
        QueueModule.forRoot(),
        CacheModule.forRoot(),
        DatabaseModule.forRoot(),
        RequestModule.forRoot(),
        LoggerModule.forRoot(),
        ResponseModule.forRoot(),

        HelperModule.forRoot(),
        PaginationModule.forRoot(),
        FileModule.forRoot(),
        StorageMainModule.forRoot(),

        ApiKeyModule.forRoot(),
        AuthModule.forRoot(),
        FeatureFlagModule.forRoot(),
        RoleModule.forRoot(),
        PolicyModule.forRoot(),
        TermPolicyModule.forRoot(),
        SessionModule.forRoot(),
        OutboxModule.forRoot(),
    ],
})
export class CommonModule {}
