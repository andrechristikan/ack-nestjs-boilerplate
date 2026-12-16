import { Global, Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import { StorageModule } from '@nestjs/storage';
import { StorageLocalController } from '@common/storage/controllers/storage.local.controller';
import { StorageDiskFactory } from '@common/storage/factories/storage.disk.factory';
import { StorageLocalDriverGuard } from '@common/storage/guards/storage.local-driver.guard';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';

/** Shared module: storage services and utilities for feature modules. */
@Global()
@Module({})
export class StorageMainModule {
    static forRoot(): DynamicModule {
        return {
            module: StorageMainModule,
            controllers: [StorageLocalController],
            providers: [
                ObjectStorageService,
                StorageErrorUtil,
                StorageLocalDriverGuard,
            ],
            exports: [ObjectStorageService, StorageErrorUtil],
            imports: [
                StorageModule.forRootAsync({
                    isGlobal: false,
                    useClass: StorageDiskFactory,
                }),
            ],
        };
    }
}
