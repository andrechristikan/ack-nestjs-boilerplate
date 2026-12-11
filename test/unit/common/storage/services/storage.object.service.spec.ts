import { Readable } from 'node:stream';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    buildPendingStoragePromise,
    buildStorageRequest,
    buildStorageResponse,
    createObjectStorageService,
    putStoragePng,
} from '@test/unit/helpers/test.unit.storage.helper';
import type { IObjectStorageServiceDoubles } from '@test/unit/helpers/test.unit.storage.helper';
import {
    InMemoryDisk,
    LocalDisk,
    S3Disk,
    StorageFileNotFoundError,
    StorageMultipartUploadError,
    StorageServiceError,
} from '@nestjs/storage';
import type { StorageFile } from '@nestjs/storage';
import { Logger, NotFoundException, StreamableFile } from '@nestjs/common';
import { StoragePublicCacheControl } from '@common/storage/constants/storage.constant';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { FileSniffSizeInBytes } from '@common/file/constants/file.constant';
import { EnumFileExtension } from '@common/file/enums/file.enum';
import { FileService } from '@common/file/services/file.service';
import {
    EnumStorageConfirmRefusal,
    EnumStorageConfirmStatus,
} from '@common/storage/enums/storage.enum';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';
import type {
    IStorageMultipartDeclaration,
    IStorageMultipartPart,
    IStorageTarget,
} from '@common/storage/interfaces/storage.interface';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import { StorageMultipartUnsupportedException } from '@common/storage/exceptions/storage.multipart-unsupported.exception';

describe('ObjectStorageService', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const signedUploadExpiresInMs = 600_000;
    const signedDownloadExpiresInMs = 300_000;
    const probeTimeoutInMs = 3000;
    const privateBaseUrl = 'https://ack-private.s3.us-east-1.amazonaws.com';
    const signingKey = 'local-signing-key-0123456789abcdefghij';
    const mib = 1024 * 1024;

    const pngBytes = Buffer.concat([
        Buffer.from([
            0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00,
            0x0d, 0x49, 0x48, 0x44, 0x52,
        ]),
        Buffer.alloc(48, 1),
    ]);

    const publicDisk = new InMemoryDisk({
        publicUrl: 'https://cdn.example.com',
        signedUrls: {
            baseUrl: 'https://ack-public.s3.us-east-1.amazonaws.com',
            keys: [signingKey],
        },
    });
    const privateDisk = new InMemoryDisk({
        signedUrls: { baseUrl: privateBaseUrl, keys: [signingKey] },
    });
    const configService = buildConfigService({});
    const configGet = vi.mocked(configService.get);
    const databaseUtil = new DatabaseUtil(configService);
    const storageErrorUtil = new StorageErrorUtil();
    const fileService: MockProxy<FileService> = mock<FileService>();
    let helperDateService: HelperDateService;
    let doubles: IObjectStorageServiceDoubles;
    let service: ObjectStorageService;

    const verifiedKey = 'users/user-1/profile/upload-1.png';

    beforeAll(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
        vi.setSystemTime(now);
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        vi.resetAllMocks();
        publicDisk.clear();
        privateDisk.clear();

        const config: Record<string, number | string> = {
            'app.timezone': 'UTC',
            'storage.signedUpload.expiresInMs': signedUploadExpiresInMs,
            'storage.signedDownload.expiresInMs': signedDownloadExpiresInMs,
            'storage.probeTimeoutInMs': probeTimeoutInMs,
        };
        configGet.mockImplementation((key: string | symbol) =>
            typeof key === 'string' ? config[key] : undefined
        );
        helperDateService = new HelperDateService(configService);
        let counter = 0;
        vi.spyOn(databaseUtil, 'createId').mockImplementation(() => {
            counter += 1;
            return `id-${counter}`;
        });

        doubles = {
            configService,
            databaseUtil,
            storageErrorUtil,
            helperDateService,
            fileService,
        };
        service = await createObjectStorageService(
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
        it('keeps one key apart on the public and the private disk', async () => {
            const publicAsset = {
                key: asset.key,
                disk: EnumStorageDisk.public,
            };
            const privateAsset = {
                key: asset.key,
                disk: EnumStorageDisk.private,
            };

            await service.write(publicAsset, Buffer.from('open'), 'text/csv');
            await service.write(
                privateAsset,
                Buffer.from('secret'),
                'text/csv'
            );

            expect(await service.readBytes(publicAsset, 6)).toEqual(
                Buffer.from('open')
            );
            expect(await service.readBytes(privateAsset, 6)).toEqual(
                Buffer.from('secret')
            );

            await service.delete(privateAsset);

            expect(await service.readBytes(publicAsset, 6)).toEqual(
                Buffer.from('open')
            );
            expect(await service.readBytes(privateAsset, 6)).toBeNull();
        });
        it('overwrites the specified private key and returns its metadata', async () => {
            await privateDisk.put(asset.key, 'old');
            const put = vi.spyOn(privateDisk, 'put');
            const result = await service.write(
                asset,
                Buffer.from('new'),
                'text/csv'
            );
            expect(result).toMatchObject({
                ...asset,
                size: 3,
                contentType: 'text/csv',
            });
            expect(put).toHaveBeenCalledWith(asset.key, Buffer.from('new'), {
                contentType: 'text/csv',
                contentLength: 3,
            });
            expect(await service.readBytes(asset, 3)).toEqual(
                Buffer.from('new')
            );
            expect(publicDisk.keys()).toEqual([]);
            expect(privateDisk.keys()).toEqual([asset.key]);
        });
        it('throws StorageKeyInvalidException for a key the disk refuses', async () => {
            await expect(
                service.write(
                    { ...asset, key: '../unsafe.csv' },
                    Buffer.from('x'),
                    'text/csv'
                )
            ).rejects.toBeInstanceOf(StorageKeyInvalidException);
            expect(privateDisk.keys()).toEqual([]);
        });
        it('translates a provider write failure', async () => {
            const failure = new StorageServiceError({
                operation: 'put',
                code: 'AccessDenied',
            });
            const exception = new StorageServiceUnavailableException(failure);
            vi.spyOn(privateDisk, 'put').mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            await expect(
                service.write(asset, Buffer.from('x'), 'text/csv')
            ).rejects.toBe(exception);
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
            await publicDisk.put(photo.key, Buffer.alloc(maxSizeInBytes + 1));
            const get = vi.spyOn(publicDisk, 'get');

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmRefusal.tooLarge,
            });
            expect(get).not.toHaveBeenCalled();
            expect(fileService.isContentOfExtension).not.toHaveBeenCalled();
        });

        it('refuses a missing object as missing', async () => {
            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmRefusal.missing,
            });
        });

        it('refuses an empty object as empty and reads no byte', async () => {
            await publicDisk.put(photo.key, Buffer.alloc(0));
            const get = vi.spyOn(publicDisk, 'get');

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmRefusal.empty,
            });
            expect(get).not.toHaveBeenCalled();
        });

        it('refuses a binary object whose leading bytes fail the content check as invalidContent', async () => {
            await publicDisk.put(photo.key, pngBytes);
            fileService.isContentOfExtension.mockResolvedValue(false);

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmRefusal.invalidContent,
            });
            expect(fileService.isContentOfExtension).toHaveBeenCalledWith(
                pngBytes,
                EnumFileExtension.png
            );
        });

        it('refuses a text object that fails the content check as invalidContent', async () => {
            const body = Buffer.from('a;b\n1;\u0000\n');
            await privateDisk.put(csv.key, body);
            fileService.isContentOfExtension.mockResolvedValue(false);

            const result = await service.confirm(
                csv,
                EnumFileExtension.csv,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmRefusal.invalidContent,
            });
            expect(fileService.isContentOfExtension).toHaveBeenCalledWith(
                body,
                EnumFileExtension.csv
            );
        });

        it('confirms a valid binary object, reads only the sniff size, and returns a null body', async () => {
            await publicDisk.put(photo.key, pngBytes, {
                contentType: 'image/png',
            });
            fileService.isContentOfExtension.mockResolvedValue(true);
            const get = vi.spyOn(publicDisk, 'get');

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
            expect(get).toHaveBeenCalledWith(photo.key, {
                range: { start: 0, end: FileSniffSizeInBytes - 1 },
            });
        });

        it('confirms a valid text object and returns its whole bytes', async () => {
            const body = Buffer.from('email;name\nada@example.com;Ada\n');
            await privateDisk.put(csv.key, body, { contentType: 'text/csv' });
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
            await publicDisk.put(photo.key, pngBytes);
            vi.spyOn(publicDisk, 'get').mockRejectedValue(
                new StorageFileNotFoundError(photo.key)
            );

            const result = await service.confirm(
                photo,
                EnumFileExtension.png,
                maxSizeInBytes
            );

            expect(result).toEqual({
                status: EnumStorageConfirmRefusal.missing,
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

        it('copies a private file to the same key on the public disk and returns the public asset', async () => {
            await privateDisk.put(source.key, '<p>hello</p>', {
                contentType: source.contentType,
            });

            const put = vi.spyOn(publicDisk, 'put');

            const result = await service.copy(source, EnumStorageDisk.public);

            expect(put).toHaveBeenCalledWith(source.key, expect.anything(), {
                contentType: source.contentType,
                contentLength: 12,
            });
            expect(result).toMatchObject({
                ...target,
                contentType: source.contentType,
                size: 12,
            });
            const head = await service.readBytes(target, 32);
            expect(head?.toString()).toBe('<p>hello</p>');
            const stored = await service.stat(target);
            expect(stored?.contentType).toBe(source.contentType);
            expect(privateDisk.keys()).toEqual([source.key]);
        });

        it('overwrites an existing file at the target key', async () => {
            await privateDisk.put(source.key, 'new', {
                contentType: source.contentType,
            });
            await publicDisk.put(source.key, 'old content');

            const result = await service.copy(source, EnumStorageDisk.public);

            expect(result?.size).toBe(3);
            const head = await service.readBytes(target, 32);
            expect(head?.toString()).toBe('new');
        });

        it('returns the etag the target disk reports, and null when it omits one', async () => {
            await privateDisk.put(source.key, 'content');
            const put = vi.spyOn(publicDisk, 'put');
            put.mockResolvedValueOnce({
                key: source.key,
                size: 7,
                contentType: source.contentType,
                etag: '"etag-1"',
            });
            put.mockResolvedValueOnce({
                key: source.key,
                size: 7,
                contentType: source.contentType,
            });

            const withEtag = await service.copy(source, EnumStorageDisk.public);
            const withoutEtag = await service.copy(
                source,
                EnumStorageDisk.public
            );

            expect(withEtag?.etag).toBe('"etag-1"');
            expect(withoutEtag?.etag).toBeNull();
        });

        it('destroys the source stream and translates the failure when the write fails', async () => {
            await privateDisk.put(source.key, 'content');
            const download = await privateDisk.get(source.key);
            const destroy = vi.spyOn(download.body, 'destroy');
            vi.spyOn(privateDisk, 'get').mockResolvedValue(download);
            const failure = new StorageServiceError({
                operation: 'put',
                code: 'AccessDenied',
            });
            const exception = new StorageServiceUnavailableException(failure);
            vi.spyOn(publicDisk, 'put').mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);

            await expect(
                service.copy(source, EnumStorageDisk.public)
            ).rejects.toBe(exception);
            expect(destroy).toHaveBeenCalled();
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });

        it('resolves null for a missing source and writes nothing', async () => {
            expect(
                await service.copy(source, EnumStorageDisk.public)
            ).toBeNull();
            expect(publicDisk.keys()).toEqual([]);
        });
    });

    describe('stat', () => {
        const asset = {
            key: 'exports/job-1.csv',
            disk: EnumStorageDisk.private,
        };
        it('reads metadata from the disk the asset names', async () => {
            await privateDisk.put(asset.key, 'abc', {
                contentType: 'text/csv',
            });
            const stat = vi.spyOn(privateDisk, 'stat');
            expect(await service.stat(asset)).toMatchObject({
                ...asset,
                size: 3,
                contentType: 'text/csv',
            });
            expect(stat).toHaveBeenCalledWith(asset.key);
        });
        it('returns provider-neutral metadata from the public disk', async () => {
            await publicDisk.put(verifiedKey, pngBytes, {
                contentType: 'image/png',
            });
            const result = await service.stat({
                key: verifiedKey,
                disk: EnumStorageDisk.public,
            });
            expect(result).toMatchObject({
                key: verifiedKey,
                disk: EnumStorageDisk.public,
                size: pngBytes.length,
                contentType: 'image/png',
            });
        });
        it('returns a null etag when the provider omits it', async () => {
            vi.spyOn(privateDisk, 'stat').mockResolvedValue({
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
            expect(await service.stat(asset)).toBeNull();
        });
        it('translates a provider stat failure', async () => {
            const failure = new StorageServiceError({
                operation: 'stat',
                code: 'AccessDenied',
            });
            const exception = new StorageServiceUnavailableException(failure);
            vi.spyOn(privateDisk, 'stat').mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            await expect(service.stat(asset)).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });
    });
    describe('readBytes', () => {
        const asset = {
            key: 'exports/job-1.csv',
            disk: EnumStorageDisk.private,
        };
        it('reads only the requested prefix from the disk the asset names', async () => {
            await privateDisk.put(asset.key, 'abcdef');
            const get = vi.spyOn(privateDisk, 'get');
            expect(await service.readBytes(asset, 3)).toEqual(
                Buffer.from('abc')
            );
            expect(get).toHaveBeenCalledWith(asset.key, {
                range: { start: 0, end: 2 },
            });
        });
        it('reads only the requested leading bytes of a private object', async () => {
            await privateDisk.put(
                'exports/users/file.csv',
                Buffer.from('name,email'),
                { contentType: 'text/csv' }
            );
            const head = await service.readBytes(
                {
                    key: 'exports/users/file.csv',
                    disk: EnumStorageDisk.private,
                },
                4
            );
            expect(head).toEqual(Buffer.from('name'));
        });
        it('resolves null for a key no disk holds', async () => {
            expect(await service.readBytes(asset, 3)).toBeNull();
        });
        it('translates a provider read failure', async () => {
            const failure = new StorageServiceError({
                operation: 'get',
                code: 'AccessDenied',
            });
            const exception = new StorageServiceUnavailableException(failure);
            vi.spyOn(privateDisk, 'get').mockRejectedValue(failure);
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            await expect(service.readBytes(asset, 3)).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });
    });
    describe('toAssetResponse', () => {
        it('maps a public asset to exactly its key, content type, size, and url', () => {
            const result = service.toAssetResponse({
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
        });

        it('returns null for an absent asset', () => {
            const result = service.toAssetResponse(null);

            expect(result).toBeNull();
        });

        it('maps a private asset to the same fields with a null url', () => {
            const result = service.toAssetResponse({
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
        });

        it('keeps only the embedded fields when handed a full stored row', () => {
            const row = {
                id: 'photo-1',
                userId: 'user-1',
                key: 'users/user-1/profile/photo.png',
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                size: 2048,
                etag: '"etag-1"',
            };

            const result = service.toAssetResponse(row);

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

        it('signs the final public key on the public disk', async () => {
            const publicSign = vi
                .spyOn(publicDisk, 'signedUpload')
                .mockResolvedValue({
                    url: 'https://storage.example.com/upload',
                    method: 'PUT',
                    headers: { 'content-type': 'image/png' },
                    expiresAt: now,
                });
            const privateSign = vi.spyOn(privateDisk, 'signedUpload');

            const result = await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 2048,
            });

            expect(result.key).toBe('users/user-1/profile/id-1.png');
            expect(publicSign).toHaveBeenCalledWith(
                result.key,
                expect.anything()
            );
            expect(privateSign).not.toHaveBeenCalled();
        });

        it('signs the final key on the private disk for a private target', async () => {
            const publicSign = vi.spyOn(publicDisk, 'signedUpload');

            const result = await service.createSignedUpload(privateTarget, {
                extension: EnumFileExtension.hbs,
                size: 64,
            });

            expect(result.key.startsWith(privateTarget.scopePrefix)).toBe(true);
            expect(result.url.startsWith(privateBaseUrl)).toBe(true);
            const claims = privateDisk.verifySignedUrl(result.url, 'PUT');
            expect(claims).toMatchObject({
                key: result.key,
                contentLength: 64,
            });
            expect(publicSign).not.toHaveBeenCalled();
        });

        it('signs a PUT for a random key under the scope and pins the declared size', async () => {
            const result = await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 2048,
            });

            expect(result.key).toBe('users/user-1/profile/id-1.png');
            expect(result).toMatchObject({
                method: 'PUT',
                headers: { 'content-type': 'image/png' },
                expiresAt: new Date(now.getTime() + signedUploadExpiresInMs),
            });
            const claims = publicDisk.verifySignedUrl(result.url, 'PUT');
            expect(claims).toMatchObject({
                key: result.key,
                contentType: 'image/png',
                contentLength: 2048,
            });
        });

        it.each([
            [EnumFileExtension.jpeg, 'jpeg', 'image/jpeg'],
            [EnumFileExtension.jpg, 'jpg', 'image/jpeg'],
        ])(
            'keeps the %s extension in the key and signs the media type of its row',
            async (extension, suffix, mediaType) => {
                const sign = vi.spyOn(publicDisk, 'signedUpload');

                const result = await service.createSignedUpload(publicTarget, {
                    extension,
                    size: 10,
                });

                expect(result.key).toBe(`users/user-1/profile/id-1.${suffix}`);
                expect(sign).toHaveBeenCalledWith(result.key, {
                    contentType: mediaType,
                    contentLength: 10,
                    expiresIn: signedUploadExpiresInMs,
                });
            }
        );

        it('draws a different key on every call', async () => {
            const first = await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 10,
            });
            const second = await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 10,
            });

            expect(first.key).not.toBe(second.key);
            expect(databaseUtil.createId).toHaveBeenCalledTimes(2);
        });

        it('writes nothing to either disk', async () => {
            await service.createSignedUpload(publicTarget, {
                extension: EnumFileExtension.png,
                size: 10,
            });

            expect(privateDisk.keys()).toEqual([]);
            expect(publicDisk.keys()).toEqual([]);
        });

        it('translates a package failure', async () => {
            const exception = new StorageServiceUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            const error = new StorageServiceError({
                operation: 'presign',
                code: 'NetworkError',
            });
            vi.spyOn(publicDisk, 'signedUpload').mockRejectedValue(error);

            await expect(
                service.createSignedUpload(publicTarget, {
                    extension: EnumFileExtension.png,
                    size: 10,
                })
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(error);
        });
    });

    describe('signedDownload', () => {
        it('signs a GET for an existing private object with the configured lifetime', async () => {
            await privateDisk.put(
                'term-policies/privacy/v1/en/content.hbs',
                '<p>hello</p>'
            );

            const result = await service.signedDownload(
                {
                    key: 'term-policies/privacy/v1/en/content.hbs',
                    disk: EnumStorageDisk.private,
                },
                { filename: 'privacy.hbs', disposition: 'attachment' }
            );

            expect(result.expiresAt).toEqual(
                new Date(now.getTime() + signedDownloadExpiresInMs)
            );
            const claims = privateDisk.verifySignedUrl(result.url, 'GET');
            expect(claims.key).toBe('term-policies/privacy/v1/en/content.hbs');
            expect(claims.contentDisposition).toContain('privacy.hbs');
        });

        it('signs a missing object and calls no stat', async () => {
            const stat = vi.spyOn(privateDisk, 'stat');

            const result = await service.signedDownload(
                {
                    key: 'term-policies/privacy/v1/en/missing.hbs',
                    disk: EnumStorageDisk.private,
                },
                {}
            );

            expect(stat).not.toHaveBeenCalled();
            const claims = privateDisk.verifySignedUrl(result.url, 'GET');
            expect(claims.key).toBe('term-policies/privacy/v1/en/missing.hbs');
        });

        it('throws the translated exception for a key the disk refuses', async () => {
            await expect(
                service.signedDownload(
                    { key: '../unsafe.hbs', disk: EnumStorageDisk.private },
                    {}
                )
            ).rejects.toBeInstanceOf(StorageKeyInvalidException);
        });

        it.each([
            ['a string', '24h' as const],
            ['a number', 86400000],
        ])(
            'uses the caller lifetime given as %s for both the URL signature and expiry',
            async (_label, expiresIn) => {
                await privateDisk.put(
                    'exports/users/outbox.csv',
                    Buffer.from('csv'),
                    { contentType: 'text/csv' }
                );
                const signedUrl = vi.spyOn(privateDisk, 'signedUrl');
                const result = await service.signedDownload(
                    {
                        key: 'exports/users/outbox.csv',
                        disk: EnumStorageDisk.private,
                    },
                    { expiresIn }
                );
                expect(signedUrl).toHaveBeenCalledWith(
                    'exports/users/outbox.csv',
                    { expiresIn }
                );
                expect(result.expiresAt).toEqual(
                    new Date('2026-01-02T00:00:00.000Z')
                );
            }
        );

        it('uses the configured lifetime when the caller passes no options', async () => {
            await privateDisk.put('exports/users/outbox.csv', 'csv');
            const signedUrl = vi.spyOn(privateDisk, 'signedUrl');

            const result = await service.signedDownload({
                key: 'exports/users/outbox.csv',
                disk: EnumStorageDisk.private,
            });

            expect(signedUrl).toHaveBeenCalledWith('exports/users/outbox.csv', {
                expiresIn: signedDownloadExpiresInMs,
            });
            expect(result.expiresAt).toEqual(
                new Date(now.getTime() + signedDownloadExpiresInMs)
            );
        });
    });

    describe('store', () => {
        const templateBytes = Buffer.from('<h1>{{title}}</h1>');

        it('writes the bytes under a new random key in the target scope and returns their metadata', async () => {
            const result = await service.store(
                {
                    disk: EnumStorageDisk.public,
                    scopePrefix: 'term-policies/privacy/v1/en/',
                },
                templateBytes,
                EnumFileExtension.hbs
            );

            const stat = await publicDisk.stat(
                'term-policies/privacy/v1/en/id-1.hbs'
            );
            expect(result).toEqual({
                key: 'term-policies/privacy/v1/en/id-1.hbs',
                disk: EnumStorageDisk.public,
                contentType: 'text/x-handlebars-template',
                size: templateBytes.length,
                etag: stat.etag ?? null,
            });
            const stored = await publicDisk.getBuffer(
                'term-policies/privacy/v1/en/id-1.hbs'
            );
            expect(stored.equals(templateBytes)).toBe(true);
            expect(privateDisk.keys()).toEqual([]);
        });

        it('keeps the extension passed in the key and writes the media type of its row', async () => {
            const put = vi.spyOn(publicDisk, 'put');

            const result = await service.store(
                {
                    disk: EnumStorageDisk.public,
                    scopePrefix: 'users/user-1/profile/',
                },
                pngBytes,
                EnumFileExtension.jpeg
            );

            expect(result.key).toBe('users/user-1/profile/id-1.jpeg');
            expect(put).toHaveBeenCalledWith(result.key, pngBytes, {
                contentType: 'image/jpeg',
                contentLength: pngBytes.length,
            });
        });

        it('returns a null etag when the disk reports none', async () => {
            vi.spyOn(publicDisk, 'put').mockResolvedValue({
                key: 'term-policies/privacy/v1/en/id-1.hbs',
                size: templateBytes.length,
                contentType: 'text/x-handlebars-template',
                lastModified: now,
            } as Awaited<ReturnType<InMemoryDisk['put']>>);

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

        it('translates a failed write and removes any partial object', async () => {
            const failure = new StorageServiceError({
                operation: 'put',
                code: 'NetworkError',
            });
            const translated = new StorageServiceUnavailableException();
            vi.spyOn(publicDisk, 'put').mockRejectedValue(failure);
            const deleteSpy = vi.spyOn(publicDisk, 'delete');
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(translated);

            await expect(
                service.store(
                    {
                        disk: EnumStorageDisk.public,
                        scopePrefix: 'term-policies/privacy/v1/en/',
                    },
                    templateBytes,
                    EnumFileExtension.hbs
                )
            ).rejects.toBe(translated);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
            expect(deleteSpy).toHaveBeenCalledWith(
                'term-policies/privacy/v1/en/id-1.hbs'
            );
        });
    });

    describe('delete', () => {
        it('removes the object from the disk the asset names', async () => {
            await publicDisk.put('users/user-1/profile/photo.png', pngBytes);
            await privateDisk.put('users/user-1/profile/photo.png', pngBytes);

            await service.delete({
                key: 'users/user-1/profile/photo.png',
                disk: EnumStorageDisk.public,
            });

            expect(publicDisk.keys()).toEqual([]);
            expect(privateDisk.keys()).toEqual([
                'users/user-1/profile/photo.png',
            ]);
        });

        it('resolves when the object is already missing', async () => {
            await expect(
                service.delete({
                    key: 'users/user-1/profile/missing.png',
                    disk: EnumStorageDisk.public,
                })
            ).resolves.toBeUndefined();
        });

        it('throws the translated exception when the disk fails', async () => {
            const exception = new StorageServiceUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            vi.spyOn(publicDisk, 'delete').mockRejectedValue(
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
            ).rejects.toBe(exception);
        });
    });

    describe('deleteQuietly', () => {
        it('removes the object from the disk the asset names', async () => {
            await privateDisk.put('users/user-1/doc.pdf', 'content');

            await service.deleteQuietly({
                key: 'users/user-1/doc.pdf',
                disk: EnumStorageDisk.private,
            });

            expect(privateDisk.keys()).toEqual([]);
        });

        it('logs the key and disk and resolves when the disk fails', async () => {
            const error = new StorageServiceError({
                operation: 'delete',
                code: 'Timeout',
            });
            vi.spyOn(publicDisk, 'delete').mockRejectedValue(error);
            const logError = vi
                .spyOn(Logger.prototype, 'error')
                .mockImplementation(() => undefined);

            await expect(
                service.deleteQuietly({
                    key: 'users/user-1/profile/photo.png',
                    disk: EnumStorageDisk.public,
                })
            ).resolves.toBeUndefined();
            expect(logError).toHaveBeenCalledWith(
                error,
                'Failed to delete public storage object users/user-1/profile/photo.png'
            );
        });
    });

    describe('probe', () => {
        it('resolves when the disk answers a one-entry listing', async () => {
            const list = vi.spyOn(publicDisk, 'list');

            await expect(
                service.probe(EnumStorageDisk.public)
            ).resolves.toBeUndefined();
            expect(list).toHaveBeenCalledWith(
                expect.objectContaining({
                    limit: 1,
                    signal: expect.any(AbortSignal),
                })
            );
        });

        it('rejects with StorageServiceUnavailableException when the listing hangs past the timeout', async () => {
            vi.spyOn(privateDisk, 'list').mockReturnValue(
                buildPendingStoragePromise()
            );

            const assertion = expect(
                service.probe(EnumStorageDisk.private)
            ).rejects.toMatchObject({
                statusCode: EnumStorageStatusCodeError.serviceUnavailable,
                messagePath: 'storage.error.serviceUnavailable',
            });
            await vi.advanceTimersByTimeAsync(probeTimeoutInMs);

            await assertion;
        });

        it('throws the translated exception when the listing fails', async () => {
            const exception = new StorageServiceUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            const error = new StorageServiceError({
                operation: 'list',
                code: 'AccessDenied',
            });
            vi.spyOn(privateDisk, 'list').mockRejectedValue(error);

            await expect(service.probe(EnumStorageDisk.private)).rejects.toBe(
                exception
            );
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(error);
        });
    });

    describe('servePublic', () => {
        it('streams the public file with the long public cache lifetime', async () => {
            await putStoragePng(publicDisk, verifiedKey, pngBytes);
            const res = buildStorageResponse();

            const result = await service.servePublic(
                verifiedKey,
                buildStorageRequest(`/api/storage/public/${verifiedKey}`),
                res
            );

            expect(result).toBeInstanceOf(StreamableFile);
            expect(res.setHeader).toHaveBeenCalledWith(
                'Cache-Control',
                StoragePublicCacheControl
            );
        });

        it('throws NotFoundException for a key the public disk lacks, whatever the private disk holds', async () => {
            await putStoragePng(privateDisk, verifiedKey, pngBytes);

            await expect(
                service.servePublic(
                    verifiedKey,
                    buildStorageRequest(`/api/storage/public/${verifiedKey}`),
                    buildStorageResponse()
                )
            ).rejects.toBeInstanceOf(NotFoundException);
        });

        it('translates a provider outage', async () => {
            const error = new StorageServiceError({
                operation: 'get',
                code: 'InternalError',
                upstreamStatus: 500,
            });
            vi.spyOn(publicDisk, 'get').mockRejectedValue(error);

            await expect(
                service.servePublic(
                    verifiedKey,
                    buildStorageRequest(`/api/storage/public/${verifiedKey}`),
                    buildStorageResponse()
                )
            ).rejects.toMatchObject({
                statusCode: EnumStorageStatusCodeError.serviceUnavailable,
            });
        });
    });

    describe('serveSigned', () => {
        it.each([EnumStorageDisk.private, EnumStorageDisk.public])(
            'streams the file a link signed on the %s disk names',
            async disk => {
                await service.write(
                    { key: verifiedKey, disk },
                    pngBytes,
                    'image/png'
                );
                const { url } = await service.signedDownload({
                    key: verifiedKey,
                    disk,
                });

                const result = await service.serveSigned(
                    disk,
                    buildStorageRequest(url),
                    buildStorageResponse()
                );

                expect(result).toBeInstanceOf(StreamableFile);
            }
        );

        it('throws StorageSignedRequestInvalidException for a link whose signature was changed', async () => {
            await service.write(
                { key: verifiedKey, disk: EnumStorageDisk.private },
                pngBytes,
                'image/png'
            );
            const { url } = await service.signedDownload({
                key: verifiedKey,
                disk: EnumStorageDisk.private,
            });
            const tampered = new URL(url);
            tampered.searchParams.set('signature', 'tampered');

            await expect(
                service.serveSigned(
                    EnumStorageDisk.private,
                    buildStorageRequest(tampered.toString()),
                    buildStorageResponse()
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.signedRequestInvalid,
            });
        });
    });

    describe('receiveSigned', () => {
        const privateTarget: IStorageTarget = {
            disk: EnumStorageDisk.private,
            scopePrefix: 'temporary/imports/users/user-1/',
        };
        const uploadHeaders = {
            'content-type': 'text/csv',
            'content-length': '3',
        };

        it('stores the body at the signed key on the signed disk and answers its etag', async () => {
            const signed = await service.createSignedUpload(privateTarget, {
                extension: EnumFileExtension.csv,
                size: 3,
            });
            const res = buildStorageResponse();

            await service.receiveSigned(
                EnumStorageDisk.private,
                buildStorageRequest(
                    signed.url,
                    uploadHeaders,
                    Buffer.from('a,b')
                ),
                res
            );

            await expect(privateDisk.stat(signed.key)).resolves.toMatchObject({
                size: 3,
                contentType: 'text/csv',
            });
            await expect(publicDisk.exists(signed.key)).resolves.toBe(false);
            expect(res.setHeader).toHaveBeenCalledWith(
                'ETag',
                expect.any(String)
            );
        });

        it('throws StorageSignedRequestInvalidException when the content type differs from the signed one', async () => {
            const signed = await service.createSignedUpload(privateTarget, {
                extension: EnumFileExtension.csv,
                size: 3,
            });

            await expect(
                service.receiveSigned(
                    EnumStorageDisk.private,
                    buildStorageRequest(
                        signed.url,
                        { ...uploadHeaders, 'content-type': 'image/png' },
                        Buffer.from('a,b')
                    ),
                    buildStorageResponse()
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.signedRequestInvalid,
            });
            await expect(privateDisk.exists(signed.key)).resolves.toBe(false);
        });

        it('throws StorageSizeInvalidException when the body does not match its Content-Length', async () => {
            const signed = await service.createSignedUpload(privateTarget, {
                extension: EnumFileExtension.csv,
                size: 3,
            });

            await expect(
                service.receiveSigned(
                    EnumStorageDisk.private,
                    buildStorageRequest(
                        signed.url,
                        uploadHeaders,
                        Buffer.from('a,b,c')
                    ),
                    buildStorageResponse()
                )
            ).rejects.toMatchObject({
                module: 'storage',
                statusCode: EnumStorageStatusCodeError.sizeInvalid,
            });
            await expect(privateDisk.exists(signed.key)).resolves.toBe(false);
        });
    });

    describe('multipart upload', () => {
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
        let s3Disk: S3Disk;

        beforeEach(async () => {
            s3Disk = Object.create(S3Disk.prototype) as S3Disk;
            service = await createObjectStorageService(
                doubles,
                publicDisk,
                s3Disk
            );
        });

        describe('startMultipartUpload', () => {
            it('throws unsupported on a local disk', async () => {
                const localService = await createObjectStorageService(
                    doubles,
                    publicDisk,
                    Object.create(LocalDisk.prototype) as LocalDisk
                );

                await expect(
                    localService.startMultipartUpload(target, declaration)
                ).rejects.toBeInstanceOf(StorageMultipartUnsupportedException);
            });

            it.each([0, -1, 1.5, Number.NaN])(
                'throws sizeInvalid for a total size of %s',
                async totalSize => {
                    const createUpload = vi.spyOn(
                        s3Disk,
                        'createMultipartUpload'
                    );

                    await expect(
                        service.startMultipartUpload(target, {
                            ...declaration,
                            totalSize,
                        })
                    ).rejects.toMatchObject({
                        module: 'storage',
                        statusCode: EnumStorageStatusCodeError.sizeInvalid,
                    });
                    expect(createUpload).not.toHaveBeenCalled();
                }
            );

            it.each([5 * mib - 1, 0, 5 * mib + 0.5])(
                'throws partSizeInvalid for a part size of %s',
                async partSize => {
                    const createUpload = vi.spyOn(
                        s3Disk,
                        'createMultipartUpload'
                    );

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
                    expect(createUpload).not.toHaveBeenCalled();
                }
            );

            it('throws partCountExceeded above 10000 parts', async () => {
                const createUpload = vi.spyOn(s3Disk, 'createMultipartUpload');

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
                expect(createUpload).not.toHaveBeenCalled();
            });

            it('starts the upload at a key under the scope with the extension media type', async () => {
                const createUpload = vi
                    .spyOn(s3Disk, 'createMultipartUpload')
                    .mockResolvedValue({
                        key: asset.key,
                        uploadId,
                    });

                const result = await service.startMultipartUpload(
                    target,
                    declaration
                );

                expect(createUpload).toHaveBeenCalledWith(asset.key, {
                    contentType: 'text/csv',
                });
                expect(result).toEqual({ key: asset.key, uploadId });
            });

            it('maps a provider outage to the unavailable exception', async () => {
                vi.spyOn(s3Disk, 'createMultipartUpload').mockRejectedValue(
                    new StorageServiceError({
                        operation: 'createMultipartUpload',
                        code: 'NetworkError',
                    })
                );

                await expect(
                    service.startMultipartUpload(target, declaration)
                ).rejects.toBeInstanceOf(StorageServiceUnavailableException);
            });
        });

        describe('signMultipartPart', () => {
            const signedPart = {
                url: 'https://storage.example.com/part',
                method: 'PUT' as const,
                headers: { 'content-length': '5242880' },
                expiresAt: now,
            };

            it('throws unsupported on a local disk', async () => {
                const localService = await createObjectStorageService(
                    doubles,
                    publicDisk,
                    Object.create(LocalDisk.prototype) as LocalDisk
                );

                await expect(
                    localService.signMultipartPart(
                        asset,
                        uploadId,
                        1,
                        declaration
                    )
                ).rejects.toBeInstanceOf(StorageMultipartUnsupportedException);
            });

            it.each([0, -1, 4, 1.5])(
                'throws partNumberInvalid for part number %s of 3',
                async partNumber => {
                    const signPart = vi.spyOn(s3Disk, 'signedUploadPart');

                    await expect(
                        service.signMultipartPart(
                            asset,
                            uploadId,
                            partNumber,
                            declaration
                        )
                    ).rejects.toMatchObject({
                        module: 'storage',
                        statusCode:
                            EnumStorageStatusCodeError.multipartPartNumberInvalid,
                    });
                    expect(signPart).not.toHaveBeenCalled();
                }
            );

            it('signs a middle part for the declared part size', async () => {
                const signPart = vi
                    .spyOn(s3Disk, 'signedUploadPart')
                    .mockResolvedValue(signedPart);

                const result = await service.signMultipartPart(
                    asset,
                    uploadId,
                    2,
                    declaration
                );

                expect(signPart).toHaveBeenCalledWith(asset.key, uploadId, 2, {
                    contentLength: 5 * mib,
                    expiresIn: signedUploadExpiresInMs,
                });
                expect(result).toEqual({ key: asset.key, ...signedPart });
            });

            it('signs the last part for the remainder', async () => {
                const signPart = vi
                    .spyOn(s3Disk, 'signedUploadPart')
                    .mockResolvedValue(signedPart);

                await service.signMultipartPart(
                    asset,
                    uploadId,
                    3,
                    declaration
                );

                expect(signPart).toHaveBeenCalledWith(asset.key, uploadId, 3, {
                    contentLength: 2 * mib,
                    expiresIn: signedUploadExpiresInMs,
                });
            });

            it('signs the only part of a one-part upload for the total size', async () => {
                const signPart = vi
                    .spyOn(s3Disk, 'signedUploadPart')
                    .mockResolvedValue(signedPart);

                await service.signMultipartPart(asset, uploadId, 1, {
                    ...declaration,
                    totalSize: 3 * mib,
                });

                expect(signPart).toHaveBeenCalledWith(asset.key, uploadId, 1, {
                    contentLength: 3 * mib,
                    expiresIn: signedUploadExpiresInMs,
                });
            });

            it('throws the declaration refusal for a part size below the minimum', async () => {
                await expect(
                    service.signMultipartPart(asset, uploadId, 1, {
                        ...declaration,
                        partSize: 1,
                    })
                ).rejects.toMatchObject({
                    statusCode:
                        EnumStorageStatusCodeError.multipartPartSizeInvalid,
                });
            });

            it('maps a provider outage to the unavailable exception', async () => {
                vi.spyOn(s3Disk, 'signedUploadPart').mockRejectedValue(
                    new StorageServiceError({
                        operation: 'signedUploadPart',
                        code: 'NetworkError',
                    })
                );

                await expect(
                    service.signMultipartPart(asset, uploadId, 1, declaration)
                ).rejects.toBeInstanceOf(StorageServiceUnavailableException);
            });
        });

        describe('listMultipartParts', () => {
            it('throws unsupported on a local disk', async () => {
                const localService = await createObjectStorageService(
                    doubles,
                    publicDisk,
                    Object.create(LocalDisk.prototype) as LocalDisk
                );

                await expect(
                    localService.listMultipartParts(asset, uploadId)
                ).rejects.toBeInstanceOf(StorageMultipartUnsupportedException);
            });

            it('returns the stored parts', async () => {
                const listParts = vi
                    .spyOn(s3Disk, 'listUploadedParts')
                    .mockResolvedValue([
                        { partNumber: 1, etag: '"etag-1"', size: 5 * mib },
                        { partNumber: 2, etag: '"etag-2"', size: 5 * mib },
                    ]);

                const result = await service.listMultipartParts(
                    asset,
                    uploadId
                );

                expect(listParts).toHaveBeenCalledWith(asset.key, uploadId);
                expect(result).toEqual([
                    { partNumber: 1, etag: '"etag-1"', size: 5 * mib },
                    { partNumber: 2, etag: '"etag-2"', size: 5 * mib },
                ]);
            });

            it('returns null when the upload is gone', async () => {
                vi.spyOn(s3Disk, 'listUploadedParts').mockRejectedValue(
                    new StorageMultipartUploadError('NoSuchUpload', uploadId)
                );

                await expect(
                    service.listMultipartParts(asset, uploadId)
                ).resolves.toBeNull();
            });

            it('maps a client fault to AppUnknownException', async () => {
                vi.spyOn(s3Disk, 'listUploadedParts').mockRejectedValue(
                    new StorageMultipartUploadError('InvalidPart', uploadId)
                );

                await expect(
                    service.listMultipartParts(asset, uploadId)
                ).rejects.toBeInstanceOf(AppUnknownException);
            });
        });

        describe('completeMultipartUpload', () => {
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
            const storedFile: StorageFile = {
                key: asset.key,
                size: csvBody.length,
                contentType: 'text/csv',
                lastModified: now,
                etag: '"final"',
                metadata: {},
            };

            it('throws unsupported on a local disk', async () => {
                const localService = await createObjectStorageService(
                    doubles,
                    publicDisk,
                    Object.create(LocalDisk.prototype) as LocalDisk
                );

                await expect(
                    localService.completeMultipartUpload(
                        asset,
                        uploadId,
                        declaration,
                        maxSizeInBytes
                    )
                ).rejects.toBeInstanceOf(StorageMultipartUnsupportedException);
            });

            it('answers missing when the upload is gone', async () => {
                vi.spyOn(s3Disk, 'listUploadedParts').mockRejectedValue(
                    new StorageMultipartUploadError('NoSuchUpload', uploadId)
                );
                const complete = vi.spyOn(s3Disk, 'completeMultipartUpload');

                const result = await service.completeMultipartUpload(
                    asset,
                    uploadId,
                    declaration,
                    maxSizeInBytes
                );

                expect(result).toEqual({
                    status: EnumStorageConfirmRefusal.missing,
                });
                expect(complete).not.toHaveBeenCalled();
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
                vi.spyOn(s3Disk, 'listUploadedParts').mockResolvedValue(listed);
                const complete = vi.spyOn(s3Disk, 'completeMultipartUpload');

                await expect(
                    service.completeMultipartUpload(
                        asset,
                        uploadId,
                        declaration,
                        maxSizeInBytes
                    )
                ).rejects.toMatchObject({
                    module: 'storage',
                    statusCode:
                        EnumStorageStatusCodeError.multipartPartsInvalid,
                });
                expect(complete).not.toHaveBeenCalled();
            });

            it('completes with the stored part numbers and etags, then confirms the object', async () => {
                vi.spyOn(s3Disk, 'listUploadedParts').mockResolvedValue(
                    storedParts
                );
                const complete = vi
                    .spyOn(s3Disk, 'completeMultipartUpload')
                    .mockResolvedValue(storedFile);
                vi.spyOn(s3Disk, 'stat').mockResolvedValue(storedFile);
                vi.spyOn(s3Disk, 'get').mockResolvedValue({
                    ...storedFile,
                    body: Readable.from([csvBody]),
                });
                fileService.isContentOfExtension.mockResolvedValue(true);

                const result = await service.completeMultipartUpload(
                    asset,
                    uploadId,
                    declaration,
                    maxSizeInBytes
                );

                expect(complete).toHaveBeenCalledWith(asset.key, uploadId, [
                    { partNumber: 1, etag: '"etag-1"' },
                    { partNumber: 2, etag: '"etag-2"' },
                    { partNumber: 3, etag: '"etag-3"' },
                ]);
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
                vi.spyOn(s3Disk, 'listUploadedParts').mockResolvedValue(
                    storedParts
                );
                vi.spyOn(s3Disk, 'completeMultipartUpload').mockResolvedValue(
                    storedFile
                );
                vi.spyOn(s3Disk, 'stat').mockResolvedValue({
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
                    status: EnumStorageConfirmRefusal.tooLarge,
                });
            });

            it('maps a provider client fault on completion to AppUnknownException', async () => {
                vi.spyOn(s3Disk, 'listUploadedParts').mockResolvedValue(
                    storedParts
                );
                vi.spyOn(s3Disk, 'completeMultipartUpload').mockRejectedValue(
                    new StorageMultipartUploadError('InvalidPart', uploadId)
                );

                await expect(
                    service.completeMultipartUpload(
                        asset,
                        uploadId,
                        declaration,
                        maxSizeInBytes
                    )
                ).rejects.toBeInstanceOf(AppUnknownException);
            });
        });

        describe('abortMultipartUpload', () => {
            it('throws unsupported on a local disk', async () => {
                const localService = await createObjectStorageService(
                    doubles,
                    publicDisk,
                    Object.create(LocalDisk.prototype) as LocalDisk
                );

                await expect(
                    localService.abortMultipartUpload(asset, uploadId)
                ).rejects.toBeInstanceOf(StorageMultipartUnsupportedException);
            });

            it('aborts the upload at the key', async () => {
                const abort = vi
                    .spyOn(s3Disk, 'abortMultipartUpload')
                    .mockResolvedValue();

                await expect(
                    service.abortMultipartUpload(asset, uploadId)
                ).resolves.toBeUndefined();

                expect(abort).toHaveBeenCalledWith(asset.key, uploadId);
            });

            it('maps a provider outage to the unavailable exception', async () => {
                vi.spyOn(s3Disk, 'abortMultipartUpload').mockRejectedValue(
                    new StorageServiceError({
                        operation: 'abortMultipartUpload',
                        code: 'NetworkError',
                    })
                );

                await expect(
                    service.abortMultipartUpload(asset, uploadId)
                ).rejects.toBeInstanceOf(StorageServiceUnavailableException);
            });
        });
    });
});
