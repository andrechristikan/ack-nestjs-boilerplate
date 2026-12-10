import { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getDiskToken } from '@nestjs/storage';
import type { StorageDisk } from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { FileService } from '@common/file/services/file.service';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { StorageLocalDriverGuard } from '@common/storage/guards/storage.local-driver.guard';
import type { EnumStorageDriver } from '@common/storage/enums/storage.enum';

export interface IObjectStorageServiceDoubles {
    configService: ConfigService;
    databaseUtil: DatabaseUtil;
    storageErrorUtil: StorageErrorUtil;
    helperDateService: HelperDateService;
    fileService: FileService;
}

export async function createObjectStorageService(
    doubles: IObjectStorageServiceDoubles,
    publicDisk: StorageDisk,
    privateDisk: StorageDisk
): Promise<ObjectStorageService> {
    const module: TestingModule = await Test.createTestingModule({
        providers: [
            ObjectStorageService,
            {
                provide: getDiskToken(EnumStorageDisk.public),
                useValue: publicDisk,
            },
            {
                provide: getDiskToken(EnumStorageDisk.private),
                useValue: privateDisk,
            },
            { provide: ConfigService, useValue: doubles.configService },
            { provide: DatabaseUtil, useValue: doubles.databaseUtil },
            { provide: StorageErrorUtil, useValue: doubles.storageErrorUtil },
            {
                provide: HelperDateService,
                useValue: doubles.helperDateService,
            },
            { provide: FileService, useValue: doubles.fileService },
        ],
    }).compile();

    return module.get(ObjectStorageService);
}

export async function buildPendingStoragePromise<T>(): Promise<T> {
    return new Promise(() => {});
}

export function buildStorageRequest(
    url: string,
    headers: Record<string, string> = {},
    body: Buffer = Buffer.alloc(0)
): Request {
    return Object.assign(Readable.from([body]), {
        originalUrl: url,
        headers,
    }) as unknown as Request;
}

export async function putStoragePng(
    disk: StorageDisk,
    key: string,
    body: Buffer
): Promise<void> {
    await disk.put(key, body, {
        contentType: 'image/png',
        contentLength: body.length,
    });
}

export function buildStorageResponse(): Response {
    return {
        setHeader: vi.fn(),
        status: vi.fn(),
        once: vi.fn(),
        destroyed: false,
    } as unknown as Response;
}

export async function createStorageLocalDriverGuard(
    configService: ConfigService,
    driver: EnumStorageDriver
): Promise<StorageLocalDriverGuard> {
    vi.mocked(configService.get).mockReturnValue(driver);

    const module: TestingModule = await Test.createTestingModule({
        providers: [
            StorageLocalDriverGuard,
            { provide: ConfigService, useValue: configService },
        ],
    }).compile();

    return module.get(StorageLocalDriverGuard);
}
