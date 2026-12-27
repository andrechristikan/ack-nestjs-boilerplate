import { Readable } from 'node:stream';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getDiskToken } from '@nestjs/storage';
import type { S3Disk, StorageDownload, StorageFile } from '@nestjs/storage';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { FileService } from '@common/file/services/file.service';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';

export interface IStorageObjectServiceDoubles {
    configService: ConfigService;
    databaseUtil: DatabaseUtil;
    storageErrorUtil: StorageErrorUtil;
    fileService: FileService;
}

export async function createStorageObjectService(
    doubles: IStorageObjectServiceDoubles,
    publicDisk: S3Disk,
    privateDisk: S3Disk
): Promise<StorageObjectService> {
    const module: TestingModule = await Test.createTestingModule({
        providers: [
            StorageObjectService,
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
            { provide: FileService, useValue: doubles.fileService },
        ],
    }).compile();

    return module.get(StorageObjectService);
}

export function buildStorageFile(
    key: string,
    size: number,
    contentType: string
): StorageFile {
    return {
        key,
        size,
        contentType,
        lastModified: new Date('2026-01-01T00:00:00.000Z'),
        etag: '"etag-1"',
        metadata: {},
    };
}

export function buildStorageDownload(
    file: StorageFile,
    body: Buffer
): StorageDownload {
    return { ...file, body: Readable.from([body]) };
}
