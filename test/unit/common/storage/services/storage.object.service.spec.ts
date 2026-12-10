import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    handleStorageUploadFile,
    buildPendingStoragePromise,
} from '@test/unit/helpers/test.unit.storage.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
    InMemoryDisk,
    StorageFileNotFoundError,
    StorageServiceError,
    getDiskToken,
} from '@nestjs/storage';
import { Logger, UnsupportedMediaTypeException } from '@nestjs/common';
import { EnumStorageDisk } from '@generated/prisma-client/client';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageObjectNotFoundException } from '@common/storage/exceptions/storage.object-not-found.exception';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';
import type { IStorageTarget } from '@common/storage/interfaces/storage.interface';

describe('ObjectStorageService', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const signedUploadExpiresInMs = 600_000;
    const signedDownloadExpiresInMs = 300_000;
    const probeTimeoutInMs = 3000;
    const privateBaseUrl = 'https://ack-private.s3.us-east-1.amazonaws.com';
    const signingKey = 'local-signing-key-0123456789abcdefghij';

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
    let helperDateService: HelperDateService;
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
                { provide: ConfigService, useValue: configService },
                { provide: DatabaseUtil, useValue: databaseUtil },
                { provide: StorageErrorUtil, useValue: storageErrorUtil },
                { provide: HelperDateService, useValue: helperDateService },
            ],
        }).compile();

        service = module.get(ObjectStorageService);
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
            await expect(
                service.readBytes(privateAsset, 6)
            ).rejects.toBeInstanceOf(StorageObjectNotFoundException);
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
            expect(head.toString()).toBe('<p>hello</p>');
            const stored = await service.stat(target);
            expect(stored.contentType).toBe(source.contentType);
            expect(privateDisk.keys()).toEqual([source.key]);
        });

        it('overwrites an existing file at the target key', async () => {
            await privateDisk.put(source.key, 'new', {
                contentType: source.contentType,
            });
            await publicDisk.put(source.key, 'old content');

            const result = await service.copy(source, EnumStorageDisk.public);

            expect(result.size).toBe(3);
            const head = await service.readBytes(target, 32);
            expect(head.toString()).toBe('new');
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

            expect(withEtag.etag).toBe('"etag-1"');
            expect(withoutEtag.etag).toBeNull();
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

        it('throws StorageObjectNotFoundException for a missing source and writes nothing', async () => {
            await expect(
                service.copy(source, EnumStorageDisk.public)
            ).rejects.toBeInstanceOf(StorageObjectNotFoundException);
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
        it('translates a missing object', async () => {
            const failure = new StorageFileNotFoundError(asset.key);
            const exception = new StorageObjectNotFoundException();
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
                contentType: 'image/png',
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
                contentType: 'text/x-handlebars-template',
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
                contentType: 'image/png',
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

        it('signs a key without an extension for an unknown content type', async () => {
            const sign = vi.spyOn(publicDisk, 'signedUpload');

            const result = await service.createSignedUpload(publicTarget, {
                contentType: 'application/x-custom-format',
                size: 10,
            });

            expect(result.key).toBe('users/user-1/profile/id-1');
            expect(sign).toHaveBeenCalledWith(result.key, {
                contentType: 'application/x-custom-format',
                contentLength: 10,
                expiresIn: signedUploadExpiresInMs,
            });
        });

        it('draws a different key on every call', async () => {
            const first = await service.createSignedUpload(publicTarget, {
                contentType: 'image/png',
                size: 10,
            });
            const second = await service.createSignedUpload(publicTarget, {
                contentType: 'image/png',
                size: 10,
            });

            expect(first.key).not.toBe(second.key);
            expect(databaseUtil.createId).toHaveBeenCalledTimes(2);
        });

        it('writes nothing to either disk', async () => {
            await service.createSignedUpload(publicTarget, {
                contentType: 'image/png',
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
                    contentType: 'image/png',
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

        it('throws the translated not-found exception for a missing object', async () => {
            const exception = new StorageObjectNotFoundException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);

            await expect(
                service.signedDownload(
                    {
                        key: 'term-policies/privacy/v1/en/missing.hbs',
                        disk: EnumStorageDisk.private,
                    },
                    {}
                )
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(
                expect.any(StorageFileNotFoundError)
            );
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
                'text/x-handlebars-template'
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
                'text/x-handlebars-template'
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
                    'text/x-handlebars-template'
                )
            ).rejects.toBe(translated);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
            expect(deleteSpy).toHaveBeenCalledWith(
                'term-policies/privacy/v1/en/id-1.hbs'
            );
        });
    });

    describe('createUploadEngine', () => {
        const target: IStorageTarget = {
            disk: EnumStorageDisk.public,
            scopePrefix: 'users/user-1/profile/',
        };

        it('streams an allowed file to a random key on the target disk with the extension of the detected type', async () => {
            const engine = service.createUploadEngine(target, [
                'image/png',
                'image/jpeg',
            ]);

            const info = await handleStorageUploadFile(engine, pngBytes);

            expect(info).toMatchObject({
                key: 'users/user-1/profile/id-1.png',
                contentType: 'image/png',
                size: pngBytes.length,
            });
            expect(publicDisk.keys()).toEqual([
                'users/user-1/profile/id-1.png',
            ]);
            expect(privateDisk.keys()).toEqual([]);
        });

        it('refuses a file whose bytes are not an allowed type and writes nothing', async () => {
            const engine = service.createUploadEngine(target, ['image/png']);

            await expect(
                handleStorageUploadFile(
                    engine,
                    Buffer.from('<html>not an image</html>')
                )
            ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
            expect(publicDisk.keys()).toEqual([]);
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
});
