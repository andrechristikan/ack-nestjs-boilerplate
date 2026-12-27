import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import type { HealthStorageResponseDto } from '@modules/health/dtos/response/health.storage.response.dto';
import { HealthService } from '@modules/health/services/health.service';
import { HealthUtil } from '@modules/health/utils/health.util';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';

@Injectable()
export class HealthCheckStorageUseCase implements IAppUseCase<
    [],
    IResponseReturn<HealthStorageResponseDto>
> {
    constructor(
        private readonly healthService: HealthService,
        private readonly healthUtil: HealthUtil
    ) {}

    async execute(): Promise<IResponseReturn<HealthStorageResponseDto>> {
        const result = await this.healthService.checkStorage();
        const data = this.healthUtil.toResponse(result);

        return { data };
    }
}
