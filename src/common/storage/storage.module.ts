import { Global, Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { StorageModule } from '@nestjs/storage';
import { StorageDiskFactory } from '@common/storage/factories/storage.disk.factory';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { StorageContentTypeUtil } from '@common/storage/utils/storage.content-type.util';

/** Shared module: storage services and utilities for feature modules. */
@Global()
@Module({})
export class StorageMainModule {
    static forRoot(): DynamicModule {
        return {
            module: StorageMainModule,
            controllers: [],
            providers: [
                ObjectStorageService,
                StorageErrorUtil,
                StorageContentTypeUtil,
            ],
            exports: [
                ObjectStorageService,
                StorageErrorUtil,
                StorageContentTypeUtil,
            ],
            imports: [
                StorageModule.forRootAsync({
                    isGlobal: false,
                    useClass: StorageDiskFactory,
                }),
            ],
        };
    }
}
