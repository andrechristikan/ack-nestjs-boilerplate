import { Injectable } from '@nestjs/common';
import type { NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { v7 as uuid } from 'uuid';
import {
    RequestCorrelationIdStoreKey,
    RequestIdMaxLength,
    RequestIdRegex,
    RequestIdStoreKey,
} from '@common/request/constants/request.constant';
import type { IRequestApp } from '@common/request/interfaces/request.interface';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { EnumRequestHeader } from '@common/request/enums/request.enum';

@Injectable()
export class RequestRequestIdMiddleware implements NestMiddleware {
    constructor(private readonly requestStoreService: RequestStoreService) {}

    use(req: IRequestApp, _res: Response, next: NextFunction): void {
        const inboundRequestId = req.headers[EnumRequestHeader.id];
        const requestId =
            typeof inboundRequestId === 'string' &&
            inboundRequestId.length <= RequestIdMaxLength &&
            RequestIdRegex.test(inboundRequestId)
                ? inboundRequestId
                : uuid();
        req.id = requestId;
        req.headers[EnumRequestHeader.id] = requestId;

        const inboundCorrelationId =
            req.headers[EnumRequestHeader.correlationId];
        const correlationId =
            typeof inboundCorrelationId === 'string' &&
            inboundCorrelationId.length <= RequestIdMaxLength &&
            RequestIdRegex.test(inboundCorrelationId)
                ? inboundCorrelationId
                : uuid();
        req.correlationId = correlationId;
        req.headers[EnumRequestHeader.correlationId] = correlationId;

        this.requestStoreService.set(RequestIdStoreKey, requestId);
        this.requestStoreService.set(
            RequestCorrelationIdStoreKey,
            correlationId
        );

        next();
    }
}
