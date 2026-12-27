import { Global, Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { StorageModule as NestJsStorageModule } from '@nestjs/storage';
import { StorageDiskFactory } from '@common/storage/factories/storage.disk.factory';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';

/** Shared module: `StorageObjectService` for every service, use case, and seed that signs, reads, writes, or deletes a stored file and for the storage health indicator, `StorageErrorUtil` for the kit's own service. */
@Global()
@Module({})
export class StorageModule {
    static forRoot(): DynamicModule {
        return {
            module: StorageModule,
            controllers: [],
            providers: [StorageObjectService, StorageErrorUtil],
            exports: [StorageObjectService, StorageErrorUtil],
            imports: [
                NestJsStorageModule.forRootAsync({
                    isGlobal: false,
                    useClass: StorageDiskFactory,
                }),
            ],
        };
    }
}
