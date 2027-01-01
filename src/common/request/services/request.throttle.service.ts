import { Injectable } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import type { EnumRequestThrottleName } from '@common/request/enums/request.enum';
import type { IRequestThrottlePolicy } from '@common/request/interfaces/request.interface';
import { RequestThrottleStorageService } from '@common/request/services/request.throttle-storage.service';
import { EnumResponseHeader } from '@common/response/enums/response.enum';

@Injectable()
export class RequestThrottleService {
    constructor(
        private readonly requestThrottleStorageService: RequestThrottleStorageService
    ) {}

    async evaluate(
        response: Response,
        name: EnumRequestThrottleName,
        tracker: string,
        policy: IRequestThrottlePolicy
    ): Promise<void> {
        const record = await this.requestThrottleStorageService.increment(
            tracker,
            policy.ttlInMs,
            policy.limit,
            policy.blockDurationInMs,
            name
        );

        if (record.isBlocked) {
            response.setHeader(
                EnumResponseHeader.retryAfter,
                record.timeToBlockExpire
            );

            throw new ThrottlerException();
        }

        response.setHeader(
            `${EnumResponseHeader.rateLimitLimit}-${name}`,
            policy.limit
        );
        response.setHeader(
            `${EnumResponseHeader.rateLimitRemaining}-${name}`,
            Math.max(0, policy.limit - record.totalHits)
        );
        response.setHeader(
            `${EnumResponseHeader.rateLimitReset}-${name}`,
            record.timeToExpire
        );
    }
}
