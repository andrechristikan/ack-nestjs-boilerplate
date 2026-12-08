import { EventEmitter } from 'node:events';
import { Writable } from 'node:stream';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Params } from 'nestjs-pino';
import { pinoHttp } from 'pino-http';
import type { Options } from 'pino-http';
import type { MockProxy } from 'vitest-mock-extended';
import { LoggerOptionService } from '@common/logger/services/logger.option.service';
import { RequestContextService } from '@common/request/services/request.context.service';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

export interface ILoggerOptionServiceDoubles {
    requestContextService: MockProxy<RequestContextService>;
    requestStoreService: MockProxy<RequestStoreService>;
}

/** Runs one request through pino-http built from `options`: the route is the logger middleware's wildcard at start and `finishRoute` once the response finishes; returns the completion line. */
export function readRequestLogLine(
    options: Params,
    url: string,
    finishRoute: { path: string } | null,
    statusCode: number
): Record<string, unknown> {
    const lines: string[] = [];
    const stream = new Writable({
        write(chunk: Buffer, _encoding, callback): void {
            lines.push(chunk.toString());
            callback();
        },
    });
    const middleware = pinoHttp({ ...(options.pinoHttp as Options), stream });
    const request = {
        method: 'DELETE',
        url,
        originalUrl: url,
        baseUrl: '',
        ip: '10.0.0.1',
        headers: { 'user-agent': 'agent' },
        route: { path: '/{*wildcard}' },
    };
    const response = Object.assign(new EventEmitter(), {
        statusCode,
        getHeaders: () => ({}),
        getHeader: () => undefined,
    });

    middleware(request as never, response as never);
    request.route = finishRoute as never;
    response.emit('finish');

    return JSON.parse(lines.at(-1)!) as Record<string, unknown>;
}

export async function createLoggerOptionService(
    configValues: Record<string, unknown>,
    doubles: ILoggerOptionServiceDoubles
): Promise<LoggerOptionService> {
    const configService = buildConfigService({
        ...TestUnitKitConfigValues,
        ...configValues,
    });

    const module = await Test.createTestingModule({
        providers: [
            ...TestUnitKitProviders,
            LoggerOptionService,
            { provide: ConfigService, useValue: configService },
            {
                provide: RequestContextService,
                useValue: doubles.requestContextService,
            },
            {
                provide: RequestStoreService,
                useValue: doubles.requestStoreService,
            },
        ],
    }).compile();

    return module.get(LoggerOptionService);
}
