import { HealthCheckStorageUseCase } from '@modules/health/use-cases/health.check-storage.use-case';
import { HealthStorageResponseSchema } from '@modules/health/dtos/response/health.storage.response.dto';
import type { HealthStorageResponseDto } from '@modules/health/dtos/response/health.storage.response.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { Response } from '@common/response/decorators/response.decorator';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { ApiKeySystemProtected } from '@modules/api-key/decorators/api-key.decorator';
import { HealthCacheControlHeaderValue } from '@modules/health/constants/health.constant';
import { HealthAwsResponseSchema } from '@modules/health/dtos/response/health.aws.response.dto';
import type { HealthAwsResponseDto } from '@modules/health/dtos/response/health.aws.response.dto';
import { HealthDatabaseResponseSchema } from '@modules/health/dtos/response/health.database.response.dto';
import type { HealthDatabaseResponseDto } from '@modules/health/dtos/response/health.database.response.dto';
import { HealthInstanceResponseSchema } from '@modules/health/dtos/response/health.instance.response.dto';
import type { HealthInstanceResponseDto } from '@modules/health/dtos/response/health.instance.response.dto';
import { HealthThirdPartyResponseSchema } from '@modules/health/dtos/response/health.third-party.response.dto';
import type { HealthThirdPartyResponseDto } from '@modules/health/dtos/response/health.third-party.response.dto';
import { HealthCheckAwsUseCase } from '@modules/health/use-cases/health.check-aws.use-case';
import { HealthCheckDatabaseUseCase } from '@modules/health/use-cases/health.check-database.use-case';
import { HealthCheckThirdPartyUseCase } from '@modules/health/use-cases/health.check-third-party.use-case';
import { HealthCheckInstanceUseCase } from '@modules/health/use-cases/health.check-instance.use-case';
import { Controller, Get, Header, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { EnumResponseHeader } from '@common/response/enums/response.enum';

@ApiTags('modules.system.health')
@Controller({
    version: VERSION_NEUTRAL,
    path: '/health',
})
export class HealthSystemController {
    constructor(
        private readonly healthCheckStorageUseCase: HealthCheckStorageUseCase,
        private readonly healthCheckAwsUseCase: HealthCheckAwsUseCase,
        private readonly healthCheckDatabaseUseCase: HealthCheckDatabaseUseCase,
        private readonly healthCheckThirdPartyUseCase: HealthCheckThirdPartyUseCase,
        private readonly healthCheckInstanceUseCase: HealthCheckInstanceUseCase
    ) {}

    @Doc({ summary: 'health check api for aws' })
    @Response('health.checkAws', { schema: HealthAwsResponseSchema })
    @Header(EnumResponseHeader.cacheControl, HealthCacheControlHeaderValue)
    @ApiKeySystemProtected()
    @Get('/aws')
    async checkAws(): Promise<IResponseReturn<HealthAwsResponseDto>> {
        return this.healthCheckAwsUseCase.execute();
    }

    @Doc({ summary: 'health check api for object storage' })
    @Response('health.checkStorage', { schema: HealthStorageResponseSchema })
    @Header(EnumResponseHeader.cacheControl, HealthCacheControlHeaderValue)
    @ApiKeySystemProtected()
    @Get('/storage')
    async checkStorage(): Promise<IResponseReturn<HealthStorageResponseDto>> {
        return this.healthCheckStorageUseCase.execute();
    }

    @Doc({ summary: 'health check api for database' })
    @Response('health.checkDatabase', { schema: HealthDatabaseResponseSchema })
    @Header(EnumResponseHeader.cacheControl, HealthCacheControlHeaderValue)
    @ApiKeySystemProtected()
    @Get('/database')
    async checkDatabase(): Promise<IResponseReturn<HealthDatabaseResponseDto>> {
        return this.healthCheckDatabaseUseCase.execute();
    }

    @Doc({ summary: 'health check api for third party services' })
    @Response('health.checkThirdParty', {
        schema: HealthThirdPartyResponseSchema,
    })
    @Header(EnumResponseHeader.cacheControl, HealthCacheControlHeaderValue)
    @ApiKeySystemProtected()
    @Get('/third-party')
    async checkThirdParty(): Promise<
        IResponseReturn<HealthThirdPartyResponseDto>
    > {
        return this.healthCheckThirdPartyUseCase.execute();
    }

    @Doc({ summary: 'health check api for instance' })
    @Response('health.checkInstance', { schema: HealthInstanceResponseSchema })
    @Header(EnumResponseHeader.cacheControl, HealthCacheControlHeaderValue)
    @ApiKeySystemProtected()
    @Get('/instance')
    async checkInstance(): Promise<IResponseReturn<HealthInstanceResponseDto>> {
        return this.healthCheckInstanceUseCase.execute();
    }
}
