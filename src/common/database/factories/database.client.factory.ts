import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@generated/prisma-client/client';
import type {
    IDatabaseClient,
    IDatabaseClientOptions,
} from '@common/database/interfaces/database.client.interface';
import { DatabaseExtensionFactory } from '@common/database/factories/database.extension.factory';
import { DatabaseUtil } from '@common/database/utils/database.util';

@Injectable()
export class DatabaseClientFactory extends PrismaClient<
    IDatabaseClientOptions,
    'error' | 'warn' | 'info'
> {
    constructor(
        protected readonly configService: ConfigService,
        protected readonly databaseUtil: DatabaseUtil,
        private readonly databaseExtensionFactory: DatabaseExtensionFactory
    ) {
        super({
            datasourceUrl: databaseUtil.buildClientUrl(
                configService.get<string>('database.url')!
            ),
            log: [
                { emit: 'event', level: 'error' },
                { emit: 'event', level: 'warn' },
                { emit: 'event', level: 'info' },
            ],
            errorFormat: 'pretty',
        });
    }

    create(): IDatabaseClient {
        const audit = this.databaseExtensionFactory.build();
        const unavailable = this.databaseExtensionFactory.buildUnavailable();
        const queryLog = this.databaseExtensionFactory.buildQueryLog();

        const audited = this.$extends(audit);

        return audited.$extends(unavailable).$extends(queryLog);
    }
}
