import { Module, RequestMethod, VERSION_NEUTRAL } from '@nestjs/common';
import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import { EnumRequestThrottleName } from '@common/request/enums/request.enum';
import { RequestRequestIdMiddleware } from '@common/request/middlewares/request.request-id.middleware';
import { RequestRequestLogMiddleware } from '@common/request/middlewares/request.request-log.middleware';
import { RequestHelmetMiddleware } from '@common/request/middlewares/request.helmet.middleware';
import { RequestBodyParserMiddleware } from '@common/request/middlewares/request.body-parser.middleware';
import { RequestCorsMiddleware } from '@common/request/middlewares/request.cors.middleware';
import { RequestUrlVersionMiddleware } from '@common/request/middlewares/request.url-version.middleware';
import { RequestResponseTimeMiddleware } from '@common/request/middlewares/request.response-time.middleware';
import { RequestCustomLanguageMiddleware } from '@common/request/middlewares/request.custom-language.middleware';
import { RequestCompressionMiddleware } from '@common/request/middlewares/request.compression.middleware';
import { RequestThrottleStorageService } from '@common/request/services/request.throttle-storage.service';
import { RequestThrottleDefaultGuard } from '@common/request/guards/request.throttle-default.guard';
import { RequestThrottleRouteGuard } from '@common/request/guards/request.throttle-route.guard';

@Module({
    controllers: [],
    providers: [
        {
            provide: APP_GUARD,
            useClass: RequestThrottleDefaultGuard,
        },
        {
            provide: APP_GUARD,
            useClass: RequestThrottleRouteGuard,
        },
    ],
    exports: [],
    imports: [
        ThrottlerModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService, RequestThrottleStorageService],
            useFactory: (
                config: ConfigService,
                storage: RequestThrottleStorageService
            ): ThrottlerModuleOptions => ({
                throttlers: [
                    {
                        name: EnumRequestThrottleName.default,
                        ttl: config.get<number>(
                            'request.throttle.default.ttlInMs'
                        )!,
                        limit: config.get<number>(
                            'request.throttle.default.limit'
                        )!,
                        blockDuration: config.get<number>(
                            'request.throttle.default.blockDurationInMs'
                        )!,
                    },
                ],
                storage,
            }),
        }),
    ],
})
export class RequestMiddlewareModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
        consumer
            .apply(
                RequestRequestIdMiddleware,
                RequestRequestLogMiddleware,
                RequestHelmetMiddleware
            )
            .forRoutes('{*wildcard}');
        consumer
            .apply(RequestBodyParserMiddleware)
            .exclude(
                {
                    path: 'storage/upload',
                    method: RequestMethod.PUT,
                    version: VERSION_NEUTRAL,
                },
                {
                    path: 'storage/private',
                    method: RequestMethod.PUT,
                    version: VERSION_NEUTRAL,
                }
            )
            .forRoutes('{*wildcard}');
        consumer
            .apply(
                RequestCorsMiddleware,
                RequestUrlVersionMiddleware,
                RequestResponseTimeMiddleware,
                RequestCustomLanguageMiddleware,
                RequestCompressionMiddleware
            )
            .forRoutes('{*wildcard}');
    }
}
