import { Global, Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { DatabaseClient } from '@common/database/constants/database.constant';
import { DatabaseClientFactory } from '@common/database/factories/database.client.factory';
import type { IDatabaseClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import { DatabaseExtensionFactory } from '@common/database/factories/database.extension.factory';
import { DatabaseUtil } from '@common/database/utils/database.util';

/** Shared module: DatabaseService for every statement, transaction, and commit hook, DatabaseUtil for every caller creating or checking an id, storing a JSON value, mapping a database error, or censoring the database URL. */
@Global()
@Module({})
export class DatabaseModule {
    static forRoot(): DynamicModule {
        return {
            module: DatabaseModule,
            controllers: [],
            providers: [
                DatabaseExtensionFactory,
                DatabaseClientFactory,
                {
                    provide: DatabaseClient,
                    useFactory: (
                        databaseClientFactory: DatabaseClientFactory
                    ): IDatabaseClient => databaseClientFactory.create(),
                    inject: [DatabaseClientFactory],
                },
                DatabaseService,
                DatabaseUtil,
            ],
            exports: [DatabaseService, DatabaseUtil],
            imports: [],
        };
    }
}
