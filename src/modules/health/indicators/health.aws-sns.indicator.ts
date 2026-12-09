import { AwsSnsService } from '@common/aws/services/aws.sns.service';
import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';
import { Injectable, Logger } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import type { HealthIndicatorResult } from '@nestjs/terminus';

@Injectable()
export class HealthAwsSnsIndicator {
    private readonly logger = new Logger(HealthAwsSnsIndicator.name);

    constructor(
        private readonly awsSnsService: AwsSnsService,
        private readonly healthIndicatorService: HealthIndicatorService
    ) {}

    async isHealthy(
        key: EnumHealthIndicatorKey
    ): Promise<HealthIndicatorResult> {
        const indicator = this.healthIndicatorService.check(key);

        try {
            const isInitialized = this.awsSnsService.isInitialized();
            if (!isInitialized) {
                return indicator.down('SNS is not configured');
            }

            const connection = await this.awsSnsService.checkConnection();

            if (!connection) {
                return indicator.down('AWS SNS connection failed');
            }

            return indicator.up();
        } catch (err: unknown) {
            this.logger.error(err, 'AWS SNS health check failed');

            return indicator.down('AWS SNS connection failed');
        }
    }
}
