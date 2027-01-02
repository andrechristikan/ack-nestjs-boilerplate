import { EnumHealthIndicatorKey } from '@modules/health/enums/health.enum';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthIndicatorService } from '@nestjs/terminus';
import type { HealthIndicatorResult } from '@nestjs/terminus';

@Injectable()
export class HealthGoogleIndicator {
    private readonly clientId: string | null;
    private readonly clientSecret: string | null;

    constructor(
        private readonly configService: ConfigService,
        private readonly healthIndicatorService: HealthIndicatorService
    ) {
        this.clientId = this.configService.get<string | null>(
            'auth.social.google.clientId'
        )!;
        this.clientSecret = this.configService.get<string | null>(
            'auth.social.google.clientSecret'
        )!;
    }

    async isHealthy(
        key: EnumHealthIndicatorKey
    ): Promise<HealthIndicatorResult> {
        const indicator = this.healthIndicatorService.check(key);

        if (this.clientId === null || this.clientSecret === null) {
            return indicator.down('Google is not configured');
        }

        return indicator.up();
    }
}
