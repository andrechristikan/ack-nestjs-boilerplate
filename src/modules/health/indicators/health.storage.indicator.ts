import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';
import { Injectable, Logger } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import type { HealthIndicatorResult } from '@nestjs/terminus';

@Injectable()
export class HealthStorageIndicator {
    private readonly logger = new Logger(HealthStorageIndicator.name);

    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly healthIndicatorService: HealthIndicatorService
    ) {}

    async isHealthy(
        key: EnumHealthIndicatorKey,
        access: EnumStorageVisibility
    ): Promise<HealthIndicatorResult> {
        const indicator = this.healthIndicatorService.check(key);

        try {
            await this.objectStorageService.probe(access);

            return indicator.up();
        } catch (err: unknown) {
            this.logger.error(err, 'Object storage health check failed');

            return indicator.down('Object storage check failed');
        }
    }
}
