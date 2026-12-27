import { Readable } from 'node:stream';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import { buildDeferred } from '@test/unit/helpers/test.unit.deferred.helper';
import { TestUnitKitConfigValues } from '@test/unit/helpers/test.unit.kit.helper';
import {
    buildStorageDownload,
    buildStorageFile,
    createStorageObjectService,
} from '@test/unit/helpers/test.unit.storage.helper';
import type { IStorageObjectServiceDoubles } from '@test/unit/helpers/test.unit.storage.helper';
import {
    StorageFileNotFoundError,
    StorageInvalidKeyError,
    StorageMultipartUploadError,
    StorageServiceError,
} from '@nestjs/storage';
import type { S3Disk, StorageListPage } from '@nestjs/storage';
import type { ConfigService } from '@nestjs/config';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { FileSniffSizeInBytes } from '@common/file/constants/file.constant';
import { EnumFileExtension } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import { EnumStorageConfirmStatus } from '@common/storage/enums/storage.enum';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageUnavailableException } from '@common/storage/exceptions/storage.unavailable.exception';
import type {
    IStorageMultipartDeclaration,
    IStorageMultipartPart,
    IStorageTarget,
} from '@common/storage/interfaces/storage.interface';
import { EnumAppStatusCodeError } from '@app/enums/app.status-code.enum';

describe('StorageObjectService', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const signedUploadExpiresInMs = 120_000;
    const signedDownloadExpiresInMs = 300_000;
    const probeTimeoutInMs = 3000;
    const mib = 1024 * 1024;

    const pngBytes = Buffer.concat([
        Buffer.from([
            0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00,
            0x0d, 0x49, 0x48, 0x44, 0x52,
        ]),
        Buffer.alloc(48, 1),
    ]);

    const publicDisk: MockProxy<S3Disk> = mock<S3Disk>();
    const privateDisk: MockProxy<S3Disk> = mock<S3Disk>();
    const storageErrorUtil = new StorageErrorUtil();
    const fileService: MockProxy<FileService> = mock<FileService>();
    let configService: MockProxy<ConfigService>;
    let databaseUtil: DatabaseUtil;
    let doubles: IStorageObjectServiceDoubles;
    let service: StorageObjectService;

    const verifiedKey = 'users/user-1/profile/upload-1.png';

    beforeEach(async () => {
        vi.resetAllMocks();

        configService = buildConfigService({
            ...TestUnitKitConfigValues,
            'storage.probeTimeoutInMs': probeTimeoutInMs,
        });
        databaseUtil = new DatabaseUtil(configService);
        let counter = 0;
        vi.spyOn(databaseUtil, 'createId').mockImplementation(() => {
            counter += 1;
            return `id-${counter}`;
        });

        doubles = {
            configService,
            databaseUtil,
            storageErrorUtil,
            fileService,
        };
        service = await createStorageObjectService(
            doubles,
            publicDisk,
            privateDisk
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('write', () => {
        const asset = {
            key: 'exports/job-1.csv',
            disk: EnumStorageDisk.private,
        };
        const written = {
            key: asset.key,
            size: 3,
            contentType: 'text/csv',
            etag: '"etag-1"',
        };

        it('writes to the disk the asset names and to no other', async () => {
            publicDisk.put.mockResolvedValue(written);
            privateDisk.put.mockResolvedValue(written);

            await Promise.all([
                service.write(
                    { key: asset.key, disk: EnumStorageDisk.public },
                    Buffer.from('open'),
                    'text/csv'
                ),
                service.write(asset, Buffer.from('secret'), 'text/csv'),
            ]);

            expect(publicDisk.put).toHaveBeenCalledTimes(1);
            expect(publicDisk.put).toHaveBeenCalledWith(
                asset.key,
                Buffer.from('open'),
                { contentType: 'text/csv', contentLength: 4 }
            );
            expect(privateDisk.put).toHaveBeenCalledTimes(1);
            expect(privateDisk.put).toHaveBeenCalledWith(
                asset.key,
                Buffer.from('secret'),
                { contentType: 'text/csv', contentLength: 6 }
            );
        });
        it('writes the body with its content type and length and returns its metadata', async () => {
            privateDisk.put.mockResolvedValue(written);

            const result = await service.write(
                asset,
                Buffer.from('new'),
                'text/csv'
            );

            expect(result).toEqual({
                ...asset,
                size: 3,
                contentType: 'text/csv',
                etag: '"etag-1"',
            });
            expect(privateDisk.put).toHaveBeenCalledWith(
                asset.key,
                Buffer.from('new'),
                {
                    contentType: 'text/csv',
                    contentLength: 3,
                }
            );
        });
        it('throws StorageKeyInvalidException for a key the disk refuses', async () => {
            privateDisk.put.mockRejectedValue(
                new StorageInvalidKeyError('path traversal')
            );

            await expect(
                service.write(
                    { ...asset, key: '../unsafe.csv' },
                    Buffer.from('x'),
                    'text/csv'
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.keyInvalid,
            });
        });
        it('translates a provider write failure', async () => {
            const failure = new StorageServiceError({
                operation: 'put',
                code: 'AccessDenied',
            });
            const exception = new StorageUnavailableException(failure);
            privateDisk.put.mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            await expect(
                service.write(asset, Buffer.from('x'), 'text/csv')
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });
    });
    describe('confirm', () => {
        const maxSizeInBytes = 1024;
        const photo = {
            key: 'users/user-1/profile/id-1.png',
            disk: EnumStorageDisk.public,
        };
        const csv = {
            key: 'temporary/imports/users/user-1/id-1.csv',
            disk: EnumStorageDisk.private,
        };

        it('refuses an object over the cap as tooLarge and reads no byte', async () => {
            publicDisk.stat.mockResolvedValue(
                buildStorageFile(photo.key, maxSizeInBytes + 1, 'image/png')
            );

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.tooLarge,
            });
            expect(publicDisk.get).not.toHaveBeenCalled();
            expect(fileService.isContentOfExtension).not.toHaveBeenCalled();
        });

        it('refuses a missing object as missing', async () => {
            publicDisk.stat.mockRejectedValue(
                new StorageFileNotFoundError(photo.key)
            );

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.missing,
            });
        });

        it('refuses an empty object as empty and reads no byte', async () => {
            publicDisk.stat.mockResolvedValue(
                buildStorageFile(photo.key, 0, 'image/png')
            );

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.empty,
            });
            expect(publicDisk.get).not.toHaveBeenCalled();
        });

        it('refuses a binary object whose leading bytes fail the content check as invalidContent', async () => {
            const file = buildStorageFile(
                photo.key,
                pngBytes.length,
                'image/png'
            );
            publicDisk.stat.mockResolvedValue(file);
            publicDisk.get.mockResolvedValue(
                buildStorageDownload(file, pngBytes)
            );
            fileService.isContentOfExtension.mockResolvedValue(false);

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.invalidContent,
            });
            expect(fileService.isContentOfExtension).toHaveBeenCalledWith(
                pngBytes,
                EnumFileExtension.png
            );
        });

        it('refuses a text object that fails the content check as invalidContent', async () => {
            const body = Buffer.from('a;b\n1;\u0000\n');
            const file = buildStorageFile(csv.key, body.length, 'text/csv');
            privateDisk.stat.mockResolvedValue(file);
            privateDisk.get.mockResolvedValue(buildStorageDownload(file, body));
            fileService.isContentOfExtension.mockResolvedValue(false);

            const result = await service.confirm(
                csv,
                EnumFileExtension.csv,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.invalidContent,
            });
            expect(fileService.isContentOfExtension).toHaveBeenCalledWith(
                body,
                EnumFileExtension.csv
            );
        });

        it('confirms a valid binary object, reads only the sniff size, and returns a null body', async () => {
            const file = buildStorageFile(
                photo.key,
                pngBytes.length,
                'image/png'
            );
            publicDisk.stat.mockResolvedValue(file);
            publicDisk.get.mockResolvedValue(
                buildStorageDownload(file, pngBytes)
            );
            fileService.isContentOfExtension.mockResolvedValue(true);

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.confirmed,
                asset: expect.objectContaining({
                    ...photo,
                    size: pngBytes.length,
                    contentType: 'image/png',
                }),
                body: null,
            });
            expect(publicDisk.get).toHaveBeenCalledWith(photo.key, {
                range: { start: 0, end: FileSniffSizeInBytes - 1 },
            });
        });

        it('confirms a valid text object and returns its whole bytes', async () => {
            const body = Buffer.from('email;name\nada@example.com;Ada\n');
            const file = buildStorageFile(csv.key, body.length, 'text/csv');
            privateDisk.stat.mockResolvedValue(file);
            privateDisk.get.mockResolvedValue(buildStorageDownload(file, body));
            fileService.isContentOfExtension.mockResolvedValue(true);

            const result = await service.confirm(
                csv,
                EnumFileExtension.csv,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.confirmed,
                asset: expect.objectContaining({
                    ...csv,
                    size: body.length,
                }),
                body,
            });
        });

        it('refuses an object that vanishes between the stat and the read as missing', async () => {
            publicDisk.stat.mockResolvedValue(
                buildStorageFile(photo.key, pngBytes.length, 'image/png')
            );
            publicDisk.get.mockRejectedValue(
                new StorageFileNotFoundError(photo.key)
            );

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.missing,
            });
        });
    });
    describe('copy', () => {
        const source = {
            key: 'term-policies/privacy/v1/en/content.hbs',
            disk: EnumStorageDisk.private,
            contentType: 'text/x-handlebars-template',
            size: 12,
            etag: null,
        };
        const target = { key: source.key, disk: EnumStorageDisk.public };
        const sourceFile = buildStorageFile(
            source.key,
            source.size,
            source.contentType
        );

        it('copies a private file to the same key on the public disk and returns the public asset', async () => {
            const download = buildStorageDownload(
                sourceFile,
                Buffer.from('<p>hello</p>')
            );
            privateDisk.get.mockResolvedValue(download);
            publicDisk.put.mockResolvedValue({
                key: source.key,
                size: 12,
                contentType: source.contentType,
                etag: '"etag-1"',
            });

            const result = await service.copy(source, EnumStorageDisk.public);

            expect(publicDisk.put).toHaveBeenCalledWith(
                source.key,
                download.body,
                {
                    contentType: source.contentType,
                    contentLength: 12,
                }
            );
            expect(result).toEqual({
                ...target,
                contentType: source.contentType,
                size: 12,
                etag: '"etag-1"',
            });
            expect(privateDisk.put).not.toHaveBeenCalled();
            expect(privateDisk.delete).not.toHaveBeenCalled();
        });

        it('returns the etag the target disk reports, and null when it omits one', async () => {
            privateDisk.get.mockResolvedValueOnce(
                buildStorageDownload(sourceFile, Buffer.from('content'))
            );
            privateDisk.get.mockResolvedValueOnce(
                buildStorageDownload(sourceFile, Buffer.from('content'))
            );
            publicDisk.put.mockResolvedValueOnce({
                key: source.key,
                size: 7,
                contentType: source.contentType,
                etag: '"etag-1"',
            });
            publicDisk.put.mockResolvedValueOnce({
                key: source.key,
                size: 7,
                contentType: source.contentType,
            });

            const [withEtag, withoutEtag] = await Promise.all([
                service.copy(source, EnumStorageDisk.public),
                service.copy(source, EnumStorageDisk.public),
            ]);

            expect(withEtag?.etag).toBe('"etag-1"');
            expect(withoutEtag?.etag).toBeNull();
        });

        it('destroys the source stream and translates the failure when the write fails', async () => {
            const download = buildStorageDownload(
                sourceFile,
                Buffer.from('content')
            );
            const destroy = vi.spyOn(download.body, 'destroy');
            privateDisk.get.mockResolvedValue(download);
            const failure = new StorageServiceError({
                operation: 'put',
                code: 'AccessDenied',
            });
            const exception = new StorageUnavailableException(failure);
            publicDisk.put.mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);

            await expect(
                service.copy(source, EnumStorageDisk.public)
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
            expect(destroy).toHaveBeenCalled();
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });

        it('resolves null for a missing source and writes nothing', async () => {
            privateDisk.get.mockRejectedValue(
                new StorageFileNotFoundError(source.key)
            );

            expect(
                await service.copy(source, EnumStorageDisk.public)
            ).toBeNull();
            expect(publicDisk.put).not.toHaveBeenCalled();
        });
    });

    describe('stat', () => {
        const asset = {
            key: 'exports/job-1.csv',
            disk: EnumStorageDisk.private,
        };
        it('reads metadata from the disk the asset names', async () => {
            privateDisk.stat.mockResolvedValue(
                buildStorageFile(asset.key, 3, 'text/csv')
            );

            expect(await service.stat(asset)).toEqual({
                ...asset,
                size: 3,
                contentType: 'text/csv',
                etag: '"etag-1"',
            });
            expect(privateDisk.stat).toHaveBeenCalledWith(asset.key);
            expect(publicDisk.stat).not.toHaveBeenCalled();
        });
        it('returns provider-neutral metadata from the public disk', async () => {
            publicDisk.stat.mockResolvedValue(
                buildStorageFile(verifiedKey, pngBytes.length, 'image/png')
            );
            const result = await service.stat({
                key: verifiedKey,
                disk: EnumStorageDisk.public,
            });
            expect(result).toEqual({
                key: verifiedKey,
                disk: EnumStorageDisk.public,
                size: pngBytes.length,
                contentType: 'image/png',
                etag: '"etag-1"',
            });
            expect(privateDisk.stat).not.toHaveBeenCalled();
        });
        it('returns a null etag when the provider omits it', async () => {
            privateDisk.stat.mockResolvedValue({
                key: asset.key,
                size: 3,
                contentType: 'text/csv',
                lastModified: now,
                metadata: {},
            });

            expect(await service.stat(asset)).toEqual({
                ...asset,
                size: 3,
                contentType: 'text/csv',
                etag: null,
            });
        });
        it('resolves null for a key no disk holds', async () => {
            privateDisk.stat.mockRejectedValue(
                new StorageFileNotFoundError(asset.key)
            );

            expect(await service.stat(asset)).toBeNull();
        });
        it('translates a provider stat failure', async () => {
            const failure = new StorageServiceError({
                operation: 'stat',
                code: 'AccessDenied',
            });
            const exception = new StorageUnavailableException(failure);
            privateDisk.stat.mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            await expect(service.stat(asset)).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });
    });
    describe('readBytes', () => {
        const asset = {
            key: 'exports/job-1.csv',
            disk: EnumStorageDisk.private,
        };
        it('reads only the requested prefix from the disk the asset names', async () => {
            privateDisk.get.mockResolvedValue(
                buildStorageDownload(
                    buildStorageFile(asset.key, 6, 'text/csv'),
                    Buffer.from('abcdef')
                )
            );

            expect(await service.readBytes(asset, 3)).toEqual(
                Buffer.from('abc')
            );
            expect(privateDisk.get).toHaveBeenCalledWith(asset.key, {
                range: { start: 0, end: 2 },
            });
            expect(publicDisk.get).not.toHaveBeenCalled();
        });
        it('resolves null for a key no disk holds', async () => {
            privateDisk.get.mockRejectedValue(
                new StorageFileNotFoundError(asset.key)
            );

            expect(await service.readBytes(asset, 3)).toBeNull();
        });
        it('translates a provider read failure', async () => {
            const failure = new StorageServiceError({
                operation: 'get',
                code: 'AccessDenied',
            });
            const exception = new StorageUnavailableException(failure);
            privateDisk.get.mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            await expect(service.readBytes(asset, 3)).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });
    });
    describe('toAssetView', () => {
        it('maps a public asset to exactly its key, content type, size, and url', () => {
            publicDisk.url.mockReturnValue(
                'https://cdn.example.com/users/user-1/profile/photo.png'
            );

            const result = service.toAssetView({
                key: 'users/user-1/profile/photo.png',
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                size: 2048,
                etag: null,
            });

            expect(result).toEqual({
                key: 'users/user-1/profile/photo.png',
                contentType: 'image/png',
                size: 2048,
                url: 'https://cdn.example.com/users/user-1/profile/photo.png',
            });
            expect(publicDisk.url).toHaveBeenCalledWith(
                'users/user-1/profile/photo.png'
            );
        });

        it('returns null for an absent asset', () => {
            const result = service.toAssetView(null);

            expect(result).toBeNull();
        });

        it('maps a private asset to the same fields with a null url', () => {
            const result = service.toAssetView({
                key: 'term-policies/privacy/v1/en/content.hbs',
                disk: EnumStorageDisk.private,
                contentType: 'text/x-handlebars-template',
                size: 64,
                etag: null,
            });

            expect(result).toEqual({
                key: 'term-policies/privacy/v1/en/content.hbs',
                contentType: 'text/x-handlebars-template',
                size: 64,
                url: null,
            });
            expect(privateDisk.url).not.toHaveBeenCalled();
        });

        it('keeps only the embedded fields when handed a full stored row', () => {
            publicDisk.url.mockReturnValue(
                'https://cdn.example.com/users/user-1/profile/photo.png'
            );
            const row = {
                id: 'photo-1',
                userId: 'user-1',
                key: 'users/user-1/profile/photo.png',
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                size: 2048,
                etag: '"etag-1"',
            };

            const result = service.toAssetView(row);

            expect(result).not.toHaveProperty('etag');
            expect(result).not.toHaveProperty('disk');
        });
    });

    describe('createSignedUpload', () => {
        const publicTarget: IStorageTarget = {
            disk: EnumStorageDisk.public,
            scopePrefix: 'users/user-1/profile/',
        };
        const privateTarget: IStorageTarget = {
            disk: EnumStorageDisk.private,
            scopePrefix: 'term-policies/privacy/v1/en/',
        };
        const signedUpload = {
            url: 'https://storage.example.com/upload',
            method: 'PUT' as const,
            headers: { 'content-type': 'image/png' },
            expiresAt: now,
        };

        beforeEach(() => {
            publicDisk.signedUpload.mockResolvedValue(signedUpload);
            privateDisk.signedUpload.mockResolvedValue(signedUpload);
        });

        it('hands the caller lifetime to the public disk and returns exactly the kit shape', async () => {
            const result = await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 2048,
                expiresInMs: signedUploadExpiresInMs,
            });

            expect(publicDisk.signedUpload).toHaveBeenCalledWith(
                'users/user-1/profile/id-1.png',
                {
                    contentType: 'image/png',
                    contentLength: 2048,
                    expiresIn: signedUploadExpiresInMs,
                }
            );
            expect(privateDisk.signedUpload).not.toHaveBeenCalled();
            expect(result).toEqual({
                key: 'users/user-1/profile/id-1.png',
                url: signedUpload.url,
                method: 'PUT',
                headers: signedUpload.headers,
                expiresInMs: signedUploadExpiresInMs,
            });
            expect(result).not.toHaveProperty('expiresAt');
        });

        it('signs the final key on the private disk for a private target', async () => {
            const result = await service.createSignedUpload(privateTarget, {
                extension: EnumFileExtension.hbs,
                size: 64,
                expiresInMs: signedUploadExpiresInMs,
            });

            expect(result.key.startsWith(privateTarget.scopePrefix)).toBe(true);
            expect(privateDisk.signedUpload).toHaveBeenCalledWith(result.key, {
                contentType: 'text/x-handlebars-template',
                contentLength: 64,
                expiresIn: signedUploadExpiresInMs,
            });
            expect(publicDisk.signedUpload).not.toHaveBeenCalled();
        });

        it.each([
            [EnumFileExtension.jpeg, 'jpeg', 'image/jpeg'],
            [EnumFileExtension.jpg, 'jpg', 'image/jpeg'],
        ])(
            'keeps the %s extension in the key and signs the media type of its row',
            async (extension, suffix, mediaType) => {
                const result = await service.createSignedUpload(publicTarget, {
                    extension,
                    size: 10,
                    expiresInMs: signedUploadExpiresInMs,
                });

                expect(result.key).toBe(`users/user-1/profile/id-1.${suffix}`);
                expect(publicDisk.signedUpload).toHaveBeenCalledWith(
                    result.key,
                    {
                        contentType: mediaType,
                        contentLength: 10,
                        expiresIn: signedUploadExpiresInMs,
                    }
                );
            }
        );

        it('passes each caller its own lifetime', async () => {
            const result = await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 10,
                expiresInMs: 45_000,
            });

            expect(result.expiresInMs).toBe(45_000);
            expect(publicDisk.signedUpload).toHaveBeenCalledWith(
                result.key,
                expect.objectContaining({ expiresIn: 45_000 })
            );
            expect(configService.get).not.toHaveBeenCalledWith(
                expect.stringContaining('ExpiresIn')
            );
        });

        it('draws a different key on every call', async () => {
            const [first, second] = await Promise.all([
                service.createSignedUpload(publicTarget, {
                    extension: EnumFileExtension.png,
                    size: 10,
                    expiresInMs: signedUploadExpiresInMs,
                }),
                service.createSignedUpload(publicTarget, {
                    extension: EnumFileExtension.png,
                    size: 10,
                    expiresInMs: signedUploadExpiresInMs,
                }),
            ]);

            expect(first.key).not.toBe(second.key);
            expect(databaseUtil.createId).toHaveBeenCalledTimes(2);
        });

        it('writes nothing to either disk', async () => {
            await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 10,
                expiresInMs: signedUploadExpiresInMs,
            });

            expect(publicDisk.put).not.toHaveBeenCalled();
            expect(privateDisk.put).not.toHaveBeenCalled();
        });

        it('translates a package failure', async () => {
            const exception = new StorageUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            const error = new StorageServiceError({
                operation: 'presign',
                code: 'NetworkError',
            });
            publicDisk.signedUpload.mockRejectedValue(error);

            await expect(
                service.createSignedUpload(publicTarget, {
                    extension: EnumFileExtension.png,
                    size: 10,
                    expiresInMs: signedUploadExpiresInMs,
                })
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(error);
        });
    });

    describe('signedDownload', () => {
        const asset = {
            key: 'term-policies/privacy/v1/en/content.hbs',
            disk: EnumStorageDisk.private,
        };
        const url = 'https://storage.example.com/download?signature=abc';

        it('hands the caller lifetime and file name to the disk and returns the kit shape', async () => {
            privateDisk.signedUrl.mockResolvedValue(url);

            const result = await service.signedDownload(asset, {
                expiresInMs: signedDownloadExpiresInMs,
                filename: 'privacy.hbs',
            });

            expect(result).toEqual({
                url,
                expiresInMs: signedDownloadExpiresInMs,
            });
            expect(privateDisk.signedUrl).toHaveBeenCalledWith(asset.key, {
                expiresIn: signedDownloadExpiresInMs,
                filename: 'privacy.hbs',
            });
            expect(publicDisk.signedUrl).not.toHaveBeenCalled();
            expect(configService.get).not.toHaveBeenCalledWith(
                expect.stringContaining('ExpiresIn')
            );
        });

        it('passes no disposition and no file name when the caller gives none', async () => {
            privateDisk.signedUrl.mockResolvedValue(url);

            await service.signedDownload(asset, {
                expiresInMs: signedDownloadExpiresInMs,
            });

            expect(privateDisk.signedUrl).toHaveBeenCalledWith(asset.key, {
                expiresIn: signedDownloadExpiresInMs,
            });
            expect(privateDisk.signedUrl).toHaveBeenCalledWith(
                asset.key,
                expect.not.objectContaining({
                    disposition: expect.anything(),
                    filename: expect.anything(),
                })
            );
        });

        it('signs a missing object and calls no stat', async () => {
            privateDisk.signedUrl.mockResolvedValue(url);

            await service.signedDownload(asset, {
                expiresInMs: signedDownloadExpiresInMs,
            });

            expect(privateDisk.stat).not.toHaveBeenCalled();
        });

        it('throws the translated exception for a key the disk refuses', async () => {
            privateDisk.signedUrl.mockRejectedValue(
                new StorageInvalidKeyError('path traversal')
            );

            await expect(
                service.signedDownload(
                    { key: '../unsafe.hbs', disk: EnumStorageDisk.private },
                    { expiresInMs: signedDownloadExpiresInMs }
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.keyInvalid,
            });
        });
    });

    describe('store', () => {
        const templateBytes = Buffer.from('<h1>{{title}}</h1>');

        it('writes the bytes under a new random key in the target scope and returns their metadata', async () => {
            publicDisk.put.mockResolvedValue({
                key: 'term-policies/privacy/v1/en/id-1.hbs',
                size: templateBytes.length,
                contentType: 'text/x-handlebars-template',
                etag: '"etag-1"',
            });

            const result = await service.store(
                {
                    disk: EnumStorageDisk.public,
                    scopePrefix: 'term-policies/privacy/v1/en/',
                },
                templateBytes,
                EnumFileExtension.hbs
            );

            expect(result).toEqual({
                key: 'term-policies/privacy/v1/en/id-1.hbs',
                disk: EnumStorageDisk.public,
                contentType: 'text/x-handlebars-template',
                size: templateBytes.length,
                etag: '"etag-1"',
            });
            expect(publicDisk.put).toHaveBeenCalledWith(
                'term-policies/privacy/v1/en/id-1.hbs',
                templateBytes,
                {
                    contentType: 'text/x-handlebars-template',
                    contentLength: templateBytes.length,
                }
            );
            expect(privateDisk.put).not.toHaveBeenCalled();
        });

        it('keeps the extension passed in the key and writes the media type of its row', async () => {
            publicDisk.put.mockResolvedValue({
                key: 'users/user-1/profile/id-1.jpeg',
                size: pngBytes.length,
                contentType: 'image/jpeg',
            });

            const result = await service.store(
                {
                    disk: EnumStorageDisk.public,
                    scopePrefix: 'users/user-1/profile/',
                },
                pngBytes,
                EnumFileExtension.jpeg
            );

            expect(result.key).toBe('users/user-1/profile/id-1.jpeg');
            expect(publicDisk.put).toHaveBeenCalledWith(result.key, pngBytes, {
                contentType: 'image/jpeg',
                contentLength: pngBytes.length,
            });
        });

        it('returns a null etag when the disk reports none', async () => {
            publicDisk.put.mockResolvedValue({
                key: 'term-policies/privacy/v1/en/id-1.hbs',
                size: templateBytes.length,
                contentType: 'text/x-handlebars-template',
            });

            const result = await service.store(
                {
                    disk: EnumStorageDisk.public,
                    scopePrefix: 'term-policies/privacy/v1/en/',
                },
                templateBytes,
                EnumFileExtension.hbs
            );

            expect(result.etag).toBeNull();
        });

        it('throws the translated exception of a failed write and calls no delete', async () => {
            const failure = new StorageServiceError({
                operation: 'put',
                code: 'NetworkError',
            });
            publicDisk.put.mockRejectedValue(failure);

            await expect(
                service.store(
                    {
                        disk: EnumStorageDisk.public,
                        scopePrefix: 'term-policies/privacy/v1/en/',
                    },
                    templateBytes,
                    EnumFileExtension.hbs
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
                rawError: failure,
            });
            expect(publicDisk.delete).not.toHaveBeenCalled();
            expect(privateDisk.delete).not.toHaveBeenCalled();
        });
    });

    describe('delete', () => {
        it('removes the object from the disk the asset names', async () => {
            publicDisk.delete.mockResolvedValue();

            await service.delete({
                key: 'users/user-1/profile/photo.png',
                disk: EnumStorageDisk.public,
            });

            expect(publicDisk.delete).toHaveBeenCalledWith(
                'users/user-1/profile/photo.png'
            );
            expect(privateDisk.delete).not.toHaveBeenCalled();
        });

        it('resolves when the object is already missing', async () => {
            publicDisk.delete.mockResolvedValue();

            await expect(
                service.delete({
                    key: 'users/user-1/profile/missing.png',
                    disk: EnumStorageDisk.public,
                })
            ).resolves.toBeUndefined();
        });

        it('throws the translated exception when the disk fails', async () => {
            const exception = new StorageUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            publicDisk.delete.mockRejectedValue(
                new StorageServiceError({
                    operation: 'delete',
                    code: 'Timeout',
                })
            );

            await expect(
                service.delete({
                    key: 'users/user-1/profile/photo.png',
                    disk: EnumStorageDisk.public,
                })
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
        });
    });

    describe('probe', () => {
        it('resolves when the disk answers a one-entry listing', async () => {
            publicDisk.list.mockResolvedValue({ entries: [] });

            await expect(
                service.probe(EnumStorageDisk.public)
            ).resolves.toBeUndefined();
            expect(publicDisk.list).toHaveBeenCalledWith(
                expect.objectContaining({
                    limit: 1,
                    signal: expect.any(AbortSignal),
                })
            );
        });

        it('throws StorageUnavailableException carrying the abort reason when its signal aborts', async () => {
            const reason = new Error('probe timed out');
            const controller = new AbortController();
            const timeout = vi
                .spyOn(AbortSignal, 'timeout')
                .mockReturnValue(controller.signal);
            const { promise, reject } = buildDeferred<StorageListPage>();
            privateDisk.list.mockReturnValue(promise);

            const assertion = expect(
                service.probe(EnumStorageDisk.private)
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
                rawError: reason,
            });
            controller.abort(reason);
            reject(controller.signal.reason);
            await assertion;

            expect(timeout).toHaveBeenCalledWith(probeTimeoutInMs);
            expect(privateDisk.list).toHaveBeenCalledWith({
                limit: 1,
                signal: controller.signal,
            });
        });

        it('throws the translated exception when the listing fails', async () => {
            const exception = new StorageUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            const error = new StorageServiceError({
                operation: 'list',
                code: 'AccessDenied',
            });
            privateDisk.list.mockRejectedValue(error);

            await expect(
                service.probe(EnumStorageDisk.private)
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(error);
        });
    });

    describe('startMultipartUpload', () => {
        const target: IStorageTarget = {
            disk: EnumStorageDisk.private,
            scopePrefix: 'temporary/imports/users/user-1/',
        };
        const declaration: IStorageMultipartDeclaration = {
            extension: EnumFileExtension.csv,
            totalSize: 12 * mib,
            partSize: 5 * mib,
        };
        const asset = {
            key: 'temporary/imports/users/user-1/id-1.csv',
            disk: EnumStorageDisk.private,
        };
        const uploadId = 'upload-1';

        it.each([0, -1, 1.5, Number.NaN])(
            'throws sizeInvalid for a total size of %s',
            async totalSize => {
                await expect(
                    service.startMultipartUpload(target, {
                        ...declaration,
                        totalSize,
                    })
                ).rejects.toMatchObject({
                    module: 'storage',
                    statusCode: EnumStorageStatusCodeError.sizeInvalid,
                });
                expect(
                    privateDisk.createMultipartUpload
                ).not.toHaveBeenCalled();
            }
        );

        it.each([5 * mib - 1, 0, 5 * mib + 0.5])(
            'throws partSizeInvalid for a part size of %s',
            async partSize => {
                await expect(
                    service.startMultipartUpload(target, {
                        ...declaration,
                        partSize,
                    })
                ).rejects.toMatchObject({
                    module: 'storage',
                    statusCode:
                        EnumStorageStatusCodeError.multipartPartSizeInvalid,
                });
                expect(
                    privateDisk.createMultipartUpload
                ).not.toHaveBeenCalled();
            }
        );

        it('throws partCountExceeded above 10000 parts', async () => {
            await expect(
                service.startMultipartUpload(target, {
                    ...declaration,
                    totalSize: 10_000 * 5 * mib + 1,
                })
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode:
                    EnumStorageStatusCodeError.multipartPartCountExceeded,
            });
            expect(privateDisk.createMultipartUpload).not.toHaveBeenCalled();
        });

        it('starts the upload at a key under the scope with the extension media type', async () => {
            privateDisk.createMultipartUpload.mockResolvedValue({
                key: asset.key,
                uploadId,
            });

            const result = await service.startMultipartUpload(
                target,
                declaration
            );

            expect(privateDisk.createMultipartUpload).toHaveBeenCalledWith(
                asset.key,
                { contentType: 'text/csv' }
            );
            expect(result).toEqual({ key: asset.key, uploadId });
        });

        it('maps a provider outage to the unavailable exception', async () => {
            privateDisk.createMultipartUpload.mockRejectedValue(
                new StorageServiceError({
                    operation: 'createMultipartUpload',
                    code: 'NetworkError',
                })
            );

            await expect(
                service.startMultipartUpload(target, declaration)
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
        });
    });

    describe('signMultipartPart', () => {
        const declaration: IStorageMultipartDeclaration = {
            extension: EnumFileExtension.csv,
            totalSize: 12 * mib,
            partSize: 5 * mib,
        };
        const asset = {
            key: 'temporary/imports/users/user-1/id-1.csv',
            disk: EnumStorageDisk.private,
        };
        const uploadId = 'upload-1';
        const signedPart = {
            url: 'https://storage.example.com/part',
            method: 'PUT' as const,
            headers: { 'content-length': '5242880' },
            expiresAt: now,
        };

        it.each([0, -1, 4, 1.5])(
            'throws partNumberInvalid for part number %s of 3',
            async partNumber => {
                await expect(
                    service.signMultipartPart(
                        asset,
                        uploadId,
                        partNumber,
                        declaration,
                        signedUploadExpiresInMs
                    )
                ).rejects.toMatchObject({
                    module: 'storage',
                    statusCode:
                        EnumStorageStatusCodeError.multipartPartNumberInvalid,
                });
                expect(privateDisk.signedUploadPart).not.toHaveBeenCalled();
            }
        );

        it('hands the caller lifetime to the disk for a middle part and returns the kit shape', async () => {
            privateDisk.signedUploadPart.mockResolvedValue(signedPart);

            const result = await service.signMultipartPart(
                asset,
                uploadId,
                2,
                declaration,
                signedUploadExpiresInMs
            );

            expect(privateDisk.signedUploadPart).toHaveBeenCalledWith(
                asset.key,
                uploadId,
                2,
                {
                    contentLength: 5 * mib,
                    expiresIn: signedUploadExpiresInMs,
                }
            );
            expect(result).toEqual({
                key: asset.key,
                url: signedPart.url,
                method: 'PUT',
                headers: signedPart.headers,
                expiresInMs: signedUploadExpiresInMs,
            });
            expect(result).not.toHaveProperty('expiresAt');
        });

        it('signs the last part for the remainder', async () => {
            privateDisk.signedUploadPart.mockResolvedValue(signedPart);

            await service.signMultipartPart(
                asset,
                uploadId,
                3,
                declaration,
                signedUploadExpiresInMs
            );

            expect(privateDisk.signedUploadPart).toHaveBeenCalledWith(
                asset.key,
                uploadId,
                3,
                {
                    contentLength: 2 * mib,
                    expiresIn: signedUploadExpiresInMs,
                }
            );
        });

        it('signs the only part of a one-part upload for the total size', async () => {
            privateDisk.signedUploadPart.mockResolvedValue(signedPart);

            await service.signMultipartPart(
                asset,
                uploadId,
                1,
                {
                    ...declaration,
                    totalSize: 3 * mib,
                },
                signedUploadExpiresInMs
            );

            expect(privateDisk.signedUploadPart).toHaveBeenCalledWith(
                asset.key,
                uploadId,
                1,
                {
                    contentLength: 3 * mib,
                    expiresIn: signedUploadExpiresInMs,
                }
            );
        });

        it('throws the declaration refusal for a part size below the minimum', async () => {
            await expect(
                service.signMultipartPart(
                    asset,
                    uploadId,
                    1,
                    {
                        ...declaration,
                        partSize: 1,
                    },
                    signedUploadExpiresInMs
                )
            ).rejects.toMatchObject({
                statusCode: EnumStorageStatusCodeError.multipartPartSizeInvalid,
            });
        });

        it('maps a provider outage to the unavailable exception', async () => {
            privateDisk.signedUploadPart.mockRejectedValue(
                new StorageServiceError({
                    operation: 'signedUploadPart',
                    code: 'NetworkError',
                })
            );

            await expect(
                service.signMultipartPart(
                    asset,
                    uploadId,
                    1,
                    declaration,
                    signedUploadExpiresInMs
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
        });
    });

    describe('listMultipartParts', () => {
        const asset = {
            key: 'temporary/imports/users/user-1/id-1.csv',
            disk: EnumStorageDisk.private,
        };
        const uploadId = 'upload-1';

        it('returns the stored parts', async () => {
            privateDisk.listUploadedParts.mockResolvedValue([
                { partNumber: 1, etag: '"etag-1"', size: 5 * mib },
                { partNumber: 2, etag: '"etag-2"', size: 5 * mib },
            ]);

            const result = await service.listMultipartParts(asset, uploadId);

            expect(privateDisk.listUploadedParts).toHaveBeenCalledWith(
                asset.key,
                uploadId
            );
            expect(result).toEqual([
                { partNumber: 1, etag: '"etag-1"', size: 5 * mib },
                { partNumber: 2, etag: '"etag-2"', size: 5 * mib },
            ]);
        });

        it('returns null when the upload is gone', async () => {
            privateDisk.listUploadedParts.mockRejectedValue(
                new StorageMultipartUploadError('NoSuchUpload', uploadId)
            );

            await expect(
                service.listMultipartParts(asset, uploadId)
            ).resolves.toBeNull();
        });

        it('maps a client fault to AppUnknownException', async () => {
            privateDisk.listUploadedParts.mockRejectedValue(
                new StorageMultipartUploadError('InvalidPart', uploadId)
            );

            await expect(
                service.listMultipartParts(asset, uploadId)
            ).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
            });
        });
    });

    describe('completeMultipartUpload', () => {
        const declaration: IStorageMultipartDeclaration = {
            extension: EnumFileExtension.csv,
            totalSize: 12 * mib,
            partSize: 5 * mib,
        };
        const asset = {
            key: 'temporary/imports/users/user-1/id-1.csv',
            disk: EnumStorageDisk.private,
        };
        const uploadId = 'upload-1';
        const maxSizeInBytes = 20 * mib;
        const firstPart: IStorageMultipartPart = {
            partNumber: 1,
            etag: '"etag-1"',
            size: 5 * mib,
        };
        const secondPart: IStorageMultipartPart = {
            partNumber: 2,
            etag: '"etag-2"',
            size: 5 * mib,
        };
        const lastPart: IStorageMultipartPart = {
            partNumber: 3,
            etag: '"etag-3"',
            size: 2 * mib,
        };
        const storedParts = [firstPart, secondPart, lastPart];
        const csvBody = Buffer.from('a,b\n1,2\n');
        const storedFile = buildStorageFile(
            asset.key,
            csvBody.length,
            'text/csv'
        );

        it('answers missing when the upload is gone', async () => {
            privateDisk.listUploadedParts.mockRejectedValue(
                new StorageMultipartUploadError('NoSuchUpload', uploadId)
            );

            const result = await service.completeMultipartUpload(
                asset,
                uploadId,
                declaration,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.missing,
            });
            expect(privateDisk.completeMultipartUpload).not.toHaveBeenCalled();
        });

        it.each([
            ['no part is stored', []],
            ['a part is missing', [firstPart, lastPart]],
            ['the last part is missing', [firstPart, secondPart]],
            [
                'a part is stored beyond the layout',
                [
                    ...storedParts,
                    { partNumber: 4, etag: '"etag-4"', size: mib },
                ],
            ],
            [
                'a middle part is off its layout size',
                [firstPart, { ...secondPart, size: 4 * mib }, lastPart],
            ],
            [
                'the last part is off its layout size',
                [firstPart, secondPart, { ...lastPart, size: 3 * mib }],
            ],
        ])('throws partsInvalid when %s', async (_label, listed) => {
            privateDisk.listUploadedParts.mockResolvedValue(listed);

            await expect(
                service.completeMultipartUpload(
                    asset,
                    uploadId,
                    declaration,
                    maxSizeInBytes
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.multipartPartsInvalid,
            });
            expect(privateDisk.completeMultipartUpload).not.toHaveBeenCalled();
        });

        it('completes with the stored part numbers and etags, then confirms the object', async () => {
            privateDisk.listUploadedParts.mockResolvedValue(storedParts);
            privateDisk.completeMultipartUpload.mockResolvedValue({
                ...storedFile,
                etag: '"final"',
            });
            privateDisk.stat.mockResolvedValue({
                ...storedFile,
                etag: '"final"',
            });
            privateDisk.get.mockResolvedValue({
                ...storedFile,
                etag: '"final"',
                body: Readable.from([csvBody]),
            });
            fileService.isContentOfExtension.mockResolvedValue(true);

            const result = await service.completeMultipartUpload(
                asset,
                uploadId,
                declaration,
                maxSizeInBytes
            );

            expect(privateDisk.completeMultipartUpload).toHaveBeenCalledWith(
                asset.key,
                uploadId,
                [
                    { partNumber: 1, etag: '"etag-1"' },
                    { partNumber: 2, etag: '"etag-2"' },
                    { partNumber: 3, etag: '"etag-3"' },
                ]
            );
            expect(fileService.isContentOfExtension).toHaveBeenCalledWith(
                csvBody,
                EnumFileExtension.csv
            );
            expect(result).toEqual({
                status: EnumStorageConfirmStatus.confirmed,
                asset: {
                    ...asset,
                    contentType: 'text/csv',
                    size: csvBody.length,
                    etag: '"final"',
                },
                body: csvBody,
            });
        });

        it('returns the confirm refusal for an object over the cap', async () => {
            privateDisk.listUploadedParts.mockResolvedValue(storedParts);
            privateDisk.completeMultipartUpload.mockResolvedValue(storedFile);
            privateDisk.stat.mockResolvedValue({
                ...storedFile,
                size: maxSizeInBytes + 1,
            });

            const result = await service.completeMultipartUpload(
                asset,
                uploadId,
                declaration,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmStatus.tooLarge,
            });
        });

        it('maps a provider client fault on completion to AppUnknownException', async () => {
            privateDisk.listUploadedParts.mockResolvedValue(storedParts);
            privateDisk.completeMultipartUpload.mockRejectedValue(
                new StorageMultipartUploadError('InvalidPart', uploadId)
            );

            await expect(
                service.completeMultipartUpload(
                    asset,
                    uploadId,
                    declaration,
                    maxSizeInBytes
                )
            ).rejects.toMatchObject({
                module: 'app',
                statusCode: EnumAppStatusCodeError.unknown,
            });
        });
    });

    describe('abortMultipartUpload', () => {
        const asset = {
            key: 'temporary/imports/users/user-1/id-1.csv',
            disk: EnumStorageDisk.private,
        };
        const uploadId = 'upload-1';

        it('aborts the upload at the key', async () => {
            privateDisk.abortMultipartUpload.mockResolvedValue();

            await expect(
                service.abortMultipartUpload(asset, uploadId)
            ).resolves.toBeUndefined();

            expect(privateDisk.abortMultipartUpload).toHaveBeenCalledWith(
                asset.key,
                uploadId
            );
        });

        it('maps a provider outage to the unavailable exception', async () => {
            privateDisk.abortMultipartUpload.mockRejectedValue(
                new StorageServiceError({
                    operation: 'abortMultipartUpload',
                    code: 'NetworkError',
                })
            );

            await expect(
                service.abortMultipartUpload(asset, uploadId)
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.unavailable,
            });
        });
    });
});
