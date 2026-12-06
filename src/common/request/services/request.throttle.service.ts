import { Injectable } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import type { EnumRequestThrottleName } from '@common/request/enums/request.enum';
import type { IRequestThrottlePolicy } from '@common/request/interfaces/request.interface';
import { RequestThrottleStorageService } from '@common/request/services/request.throttle-storage.service';
import { EnumRequestHeader } from '@common/request/enums/request.enum';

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
            response.setHeader('Retry-After', record.timeToBlockExpire);

            throw new ThrottlerException();
        }

        response.setHeader(
            `${EnumRequestHeader.rateLimit}-Limit-${name}`,
            policy.limit
        );
        response.setHeader(
            `${EnumRequestHeader.rateLimit}-Remaining-${name}`,
            Math.max(0, policy.limit - record.totalHits)
        );
        response.setHeader(
            `${EnumRequestHeader.rateLimit}-Reset-${name}`,
            record.timeToExpire
        );
    }
}
