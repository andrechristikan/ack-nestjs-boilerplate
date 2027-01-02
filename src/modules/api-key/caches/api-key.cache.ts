import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ICacheLease } from '@common/cache/interfaces/cache.interface';
import { HelperStringService } from '@common/helper/services/helper.string.service';

@Injectable()
export class ApiKeyCache {
    private readonly keyPattern: string;
    readonly cacheTtlInMs: number;
    private readonly leaseKeyPattern: string;
    private readonly leaseTtlInMs: number;

    constructor(
        private readonly configService: ConfigService,
        private readonly helperStringService: HelperStringService
    ) {
        this.keyPattern = this.configService.get<string>(
            'auth.xApiKey.keyPattern'
        )!;
        this.cacheTtlInMs = this.configService.get<number>(
            'auth.xApiKey.cacheTtlInMs'
        )!;
        this.leaseKeyPattern = this.configService.get<string>(
            'auth.xApiKey.leaseKeyPattern'
        )!;
        this.leaseTtlInMs = this.configService.get<number>(
            'auth.xApiKey.leaseTtlInMs'
        )!;
    }

    private buildApiKeyLeaseKey(key: string): string {
        return this.helperStringService.fillPattern(this.leaseKeyPattern, {
            key,
        });
    }

    buildApiKeyKey(key: string): string {
        return this.helperStringService.fillPattern(this.keyPattern, { key });
    }

    buildApiKeyLease(key: string): ICacheLease {
        const leaseKey = this.buildApiKeyLeaseKey(key);

        return { key: leaseKey, ttlInMs: this.leaseTtlInMs };
    }

    buildApiKeyKeys(key: string): string[] {
        return [this.buildApiKeyKey(key), this.buildApiKeyLeaseKey(key)];
    }
}
