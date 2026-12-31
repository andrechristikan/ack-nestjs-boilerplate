import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { MockProxy } from 'vitest-mock-extended';
import { Prisma } from '@generated/prisma-client/client';
import { DatabaseClient } from '@common/database/constants/database.constant';
import { DatabaseRepositoryBase } from '@common/database/bases/database.repository.base';
import type { IDatabaseErrorContract } from '@common/database/interfaces/database.interface';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { DatabaseClientFactory } from '@common/database/factories/database.client.factory';
import type { IDatabaseClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import type { IDatabaseData } from '@common/database/interfaces/database.extension.interface';
import { DatabaseExtensionFactory } from '@common/database/factories/database.extension.factory';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

export interface IExtensionQueryArgs {
    model: string;
    args: IDatabaseData;
    query: (args: IDatabaseData) => Promise<unknown>;
}

export interface IExtension {
    query: {
        $allModels: {
            create: (input: IExtensionQueryArgs) => Promise<unknown>;
            createMany: (input: IExtensionQueryArgs) => Promise<unknown>;
            update: (input: IExtensionQueryArgs) => Promise<unknown>;
            updateMany: (input: IExtensionQueryArgs) => Promise<unknown>;
            upsert: (input: IExtensionQueryArgs) => Promise<unknown>;
        };
    };
    model: {
        $allModels: {
            softDelete: (
                this: { update: (args: IDatabaseData) => Promise<unknown> },
                args: IDatabaseData
            ) => Promise<unknown>;
            restore: (
                this: { update: (args: IDatabaseData) => Promise<unknown> },
                args: IDatabaseData
            ) => Promise<unknown>;
        };
    };
}

/** The stub client's $extends returns its argument, so the extension's hooks are reachable. */
export function extractDatabaseExtension(
    factory: DatabaseExtensionFactory
): IExtension {
    const applyExtension = factory.build() as unknown as (client: {
        $extends: (ext: unknown) => unknown;
    }) => unknown;

    return applyExtension({
        $extends: (ext: unknown) => ext,
    }) as IExtension;
}

export interface IOperationExtensionQueryArgs {
    model?: string;
    operation: string;
    args: unknown;
    query: (args: unknown) => Promise<unknown>;
}

export interface IOperationExtension {
    query: {
        $allOperations: (
            input: IOperationExtensionQueryArgs
        ) => Promise<unknown>;
    };
}

/** The stub client's $extends returns its argument, so the unavailable extension's hook is reachable. */
export function extractDatabaseUnavailableExtension(
    factory: DatabaseExtensionFactory
): IOperationExtension {
    const applyExtension = factory.buildUnavailable() as unknown as (client: {
        $extends: (ext: unknown) => unknown;
    }) => unknown;

    return applyExtension({
        $extends: (ext: unknown) => ext,
    }) as IOperationExtension;
}

/** The stub client's $extends returns its argument, so the query log extension's hook is reachable. */
export function extractDatabaseQueryLogExtension(
    factory: DatabaseExtensionFactory
): IOperationExtension {
    const applyExtension = factory.buildQueryLog() as unknown as (client: {
        $extends: (ext: unknown) => unknown;
    }) => unknown;

    return applyExtension({
        $extends: (ext: unknown) => ext,
    }) as IOperationExtension;
}

export async function createDatabaseExtensionFactory(
    configValues: Record<string, boolean | number>,
    requestStoreService: MockProxy<RequestStoreService>
): Promise<DatabaseExtensionFactory> {
    const configService = buildConfigService({
        ...TestUnitKitConfigValues,
        ...configValues,
    });

    const module = await Test.createTestingModule({
        providers: [
            DatabaseExtensionFactory,
            { provide: RequestStoreService, useValue: requestStoreService },
            HelperDateService,
            DatabaseUtil,
            { provide: ConfigService, useValue: configService },
        ],
    }).compile();

    return module.get(DatabaseExtensionFactory);
}

export async function createDatabaseService(
    configValues: Record<string, boolean | number>,
    databaseClientFactory: MockProxy<DatabaseClientFactory>,
    client: MockProxy<IDatabaseClient>
): Promise<DatabaseService> {
    const configService = buildConfigService({
        ...TestUnitKitConfigValues,
        ...configValues,
    });

    const module = await Test.createTestingModule({
        providers: [
            ...TestUnitKitProviders,
            DatabaseService,
            { provide: ConfigService, useValue: configService },
            {
                provide: DatabaseClientFactory,
                useValue: databaseClientFactory,
            },
            { provide: DatabaseClient, useValue: client },
        ],
    }).compile();

    return module.get(DatabaseService);
}

export function buildPrismaKnownRequestError(
    code: string,
    target: string | null = null
): Prisma.PrismaClientKnownRequestError {
    return new Prisma.PrismaClientKnownRequestError('prisma failure', {
        code,
        clientVersion: '6.19.0',
        meta: target === null ? {} : { target: [target] },
    });
}

/** An instance of the abstract base with its two abstract members filled, built without a class declaration. */
export function buildDatabaseRepository(
    databaseUtil: DatabaseUtil,
    errorContract: IDatabaseErrorContract
): DatabaseRepositoryBase {
    return Object.create(DatabaseRepositoryBase.prototype, {
        databaseUtil: { value: databaseUtil },
        errorContract: { value: errorContract },
    }) as DatabaseRepositoryBase;
}
