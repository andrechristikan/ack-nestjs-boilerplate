import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    handleStorageUploadFile,
    putStorageObjectAt,
    buildStorageObjectKeys,
    buildPendingStoragePromise,
} from '@test/unit/helpers/test.unit.storage.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
    InMemoryDisk,
    StorageFileNotFoundError,
    StorageInvalidKeyError,
    StorageServiceError,
    getDiskToken,
} from '@nestjs/storage';
import { Logger, UnsupportedMediaTypeException } from '@nestjs/common';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { StorageErrorUtil } from '@common/storage/utils/storage.error.util';
import { StorageContentTypeUtil } from '@common/storage/utils/storage.content-type.util';
import { DatabaseUtil } from '@common/database/utils/database.util';
import { HelperDateService } from '@common/helper/services/helper.date.service';
import { EnumStorageStatusCodeError } from '@common/storage/enums/storage.status-code.enum';
import { StorageObjectNotFoundException } from '@common/storage/exceptions/storage.object-not-found.exception';
import { StorageKeyInvalidException } from '@common/storage/exceptions/storage.key-invalid.exception';
import { StorageSizeInvalidException } from '@common/storage/exceptions/storage.size-invalid.exception';
import { StorageContentTypeInvalidException } from '@common/storage/exceptions/storage.content-type-invalid.exception';
import { StorageServiceUnavailableException } from '@common/storage/exceptions/storage.service-unavailable.exception';
import { AppUnknownException } from '@app/exceptions/app.unknown.exception';
import type {
    IStorageTarget,
    IStorageVerifyRules,
} from '@common/storage/interfaces/storage.interface';

describe('ObjectStorageService', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const signedUploadExpiresInMs = 600_000;
    const signedDownloadExpiresInMs = 300_000;
    const probeTimeoutInMs = 3000;
    const privateBaseUrl = 'https://api.example.com/api/storage/private';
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
            baseUrl: 'https://api.example.com/api/storage/upload',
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

    const photoRules: IStorageVerifyRules = {
        scopePrefix: 'users/user-1/profile/',
        maxSizeInBytes: 1024,
        contentTypes: ['image/png', 'image/jpeg'],
    };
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
                    provide: getDiskToken(EnumStorageVisibility.public),
                    useValue: publicDisk,
                },
                {
                    provide: getDiskToken(EnumStorageVisibility.private),
                    useValue: privateDisk,
                },
                { provide: ConfigService, useValue: configService },
                { provide: DatabaseUtil, useValue: databaseUtil },
                { provide: StorageErrorUtil, useValue: storageErrorUtil },
                StorageContentTypeUtil,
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
            visibility: EnumStorageVisibility.private,
        };
        it('overwrites the specified private key and returns its metadata', async () => {
            await privateDisk.put(asset.key, 'old');
            const put = vi.spyOn(privateDisk, 'put');
            const result = await service.write(asset, {
                body: Buffer.from('new'),
                contentType: 'text/csv',
            });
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
        it('refuses an unsafe key before writing', async () => {
            const put = vi.spyOn(privateDisk, 'put');
            await expect(
                service.write(
                    { ...asset, key: '../unsafe.csv' },
                    { body: Buffer.from('x'), contentType: 'text/csv' }
                )
            ).rejects.toBeInstanceOf(StorageKeyInvalidException);
            expect(put).not.toHaveBeenCalled();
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
                service.write(asset, {
                    body: Buffer.from('x'),
                    contentType: 'text/csv',
                })
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(failure);
        });
    });
    describe('stat', () => {
        const asset = {
            key: 'exports/job-1.csv',
            visibility: EnumStorageVisibility.private,
        };
        it('reads metadata from the asset visibility disk', async () => {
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
            visibility: EnumStorageVisibility.private,
        };
        it('reads only the requested prefix from the asset visibility disk', async () => {
            await privateDisk.put(asset.key, 'abcdef');
            const get = vi.spyOn(privateDisk, 'get');
            expect(await service.readBytes(asset, 3)).toEqual(
                Buffer.from('abc')
            );
            expect(get).toHaveBeenCalledWith(asset.key, {
                range: { start: 0, end: 2 },
            });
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
    describe('publicUrl', () => {
        it('returns the public disk URL of a public asset', () => {
            const result = service.publicUrl({
                key: 'users/user-1/profile/photo.png',
                visibility: EnumStorageVisibility.public,
            });

            expect(result).toBe(
                'https://cdn.example.com/users/user-1/profile/photo.png'
            );
        });

        it('throws AppUnknownException for a private asset', () => {
            expect(() =>
                service.publicUrl({
                    key: 'term-policies/privacy/v1/en/content.hbs',
                    visibility: EnumStorageVisibility.private,
                })
            ).toThrow(AppUnknownException);
        });
    });

    describe('toAssetResponse', () => {
        it('resolves the url of a public asset and leaves the stored size and etag out', () => {
            const result = service.toAssetResponse({
                key: 'users/user-1/profile/photo.png',
                visibility: EnumStorageVisibility.public,
                contentType: 'image/png',
            });

            expect(result).toEqual({
                key: 'users/user-1/profile/photo.png',
                visibility: EnumStorageVisibility.public,
                contentType: 'image/png',
                url: 'https://cdn.example.com/users/user-1/profile/photo.png',
            });
        });

        it('returns null for an absent asset', () => {
            const result = service.toAssetResponse(null);

            expect(result).toBeNull();
        });

        it('returns a null url for a private asset', () => {
            const result = service.toAssetResponse({
                key: 'term-policies/privacy/v1/en/content.hbs',
                visibility: EnumStorageVisibility.private,
                contentType: 'text/x-handlebars-template',
            });

            expect(result).toEqual({
                key: 'term-policies/privacy/v1/en/content.hbs',
                visibility: EnumStorageVisibility.private,
                contentType: 'text/x-handlebars-template',
                url: null,
            });
        });

        it('keeps only the embedded fields when handed a full stored row', () => {
            const row = {
                id: 'photo-1',
                userId: 'user-1',
                key: 'users/user-1/profile/photo.png',
                visibility: EnumStorageVisibility.public,
                contentType: 'image/png',
                size: 2048n,
                etag: '"etag-1"',
            };

            const result = service.toAssetResponse(row);

            expect(result).not.toHaveProperty('size');
            expect(result).not.toHaveProperty('etag');
        });
    });

    describe('createSignedUpload', () => {
        it('signs the final public key on the public disk', async () => {
            const sign = vi
                .spyOn(publicDisk, 'signedUpload')
                .mockResolvedValue({
                    url: 'https://storage.example.com/upload',
                    method: 'PUT',
                    headers: { 'content-type': 'image/png' },
                    expiresAt: now,
                });

            const result = await service.createSignedUpload(
                'users/user-1/profile/',
                { contentType: 'image/png', size: 2048 }
            );

            expect(result.key).toBe('users/user-1/profile/id-1.png');
            expect(sign).toHaveBeenCalledWith(result.key, expect.anything());
        });

        it('signs a PUT for a random key under the scope and pins the declared size', async () => {
            const result = await service.createSignedUpload(
                'users/user-1/profile/',
                { contentType: 'image/png', size: 2048 }
            );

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

            const result = await service.createSignedUpload(
                'users/user-1/profile/',
                { contentType: 'application/x-custom-format', size: 10 }
            );

            expect(result.key).toBe('users/user-1/profile/id-1');
            expect(sign).toHaveBeenCalledWith(result.key, {
                contentType: 'application/x-custom-format',
                contentLength: 10,
                expiresIn: signedUploadExpiresInMs,
            });
        });

        it('draws a different key on every call', async () => {
            const first = await service.createSignedUpload(
                'users/user-1/profile/',
                { contentType: 'image/png', size: 10 }
            );
            const second = await service.createSignedUpload(
                'users/user-1/profile/',
                { contentType: 'image/png', size: 10 }
            );

            expect(first.key).not.toBe(second.key);
            expect(databaseUtil.createId).toHaveBeenCalledTimes(2);
        });

        it('writes nothing to either disk', async () => {
            await service.createSignedUpload('users/user-1/profile/', {
                contentType: 'image/png',
                size: 10,
            });

            expect(privateDisk.keys()).toEqual([]);
            expect(publicDisk.keys()).toEqual([]);
        });

        it.each([
            ['a parent segment', 'users/../admin/'],
            ['a leading slash', '/users/user-1/'],
            ['no trailing slash', 'users/user-1'],
            ['an empty scope', ''],
        ])(
            'throws StorageKeyInvalidException for a scope with %s',
            async (_label, scope) => {
                await expect(
                    service.createSignedUpload(scope, {
                        contentType: 'image/png',
                        size: 10,
                    })
                ).rejects.toMatchObject({
                    statusCode: EnumStorageStatusCodeError.keyInvalid,
                    messagePath: 'storage.error.keyInvalid',
                });
            }
        );

        it.each([0, -1])(
            'throws StorageSizeInvalidException for a declared size of %s without signing',
            async size => {
                const sign = vi.spyOn(publicDisk, 'signedUpload');

                await expect(
                    service.createSignedUpload('users/user-1/profile/', {
                        contentType: 'image/png',
                        size,
                    })
                ).rejects.toBeInstanceOf(StorageSizeInvalidException);
                expect(sign).not.toHaveBeenCalled();
                expect(databaseUtil.createId).not.toHaveBeenCalled();
            }
        );

        it('translates a package failure', async () => {
            const exception = new StorageServiceUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            const error = new StorageServiceError({
                operation: 'presign',
                code: 'NetworkError',
            });
            vi.spyOn(publicDisk, 'signedUpload').mockRejectedValue(error);

            await expect(
                service.createSignedUpload('users/user-1/profile/', {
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
                    visibility: EnumStorageVisibility.private,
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
                        visibility: EnumStorageVisibility.private,
                    },
                    {}
                )
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(
                expect.any(StorageFileNotFoundError)
            );
        });
    });

    describe('signedDownload export lifetime', () => {
        it('uses the caller lifetime for both the URL signature and expiry', async () => {
            await privateDisk.put(
                'exports/users/outbox.csv',
                Buffer.from('csv'),
                { contentType: 'text/csv' }
            );
            const signedUrl = vi.spyOn(privateDisk, 'signedUrl');
            const result = await service.signedDownload(
                {
                    key: 'exports/users/outbox.csv',
                    visibility: EnumStorageVisibility.private,
                },
                { expiresInMs: 86400000 }
            );
            expect(signedUrl).toHaveBeenCalledWith('exports/users/outbox.csv', {
                expiresIn: 86400000,
            });
            expect(result.expiresAt).toEqual(
                new Date('2026-01-02T00:00:00.000Z')
            );
        });
    });

    describe('verifyUpload', () => {
        it('returns the size, detected content type and etag of an allowed uploaded object', async () => {
            const written = await publicDisk.put(verifiedKey, pngBytes, {
                contentType: 'image/jpeg',
            });

            const result = await service.verifyUpload(verifiedKey, photoRules);

            expect(result).toEqual({
                key: verifiedKey,
                visibility: EnumStorageVisibility.public,
                contentType: 'image/png',
                size: pngBytes.length,
                etag: written.etag,
            });
        });

        it.each([
            ['another user scope', 'users/user-2/profile/upload-1.png'],
            [
                'a parent segment',
                'users/user-1/profile/../../user-2/profile/upload-1.png',
            ],
            ['a leading slash', '/users/user-1/profile/upload-1.png'],
        ])(
            'throws StorageKeyInvalidException for %s without reading the object',
            async (_label, key) => {
                const stat = vi.spyOn(publicDisk, 'stat');
                const get = vi.spyOn(publicDisk, 'get');

                await expect(
                    service.verifyUpload(key, photoRules)
                ).rejects.toMatchObject({
                    statusCode: EnumStorageStatusCodeError.keyInvalid,
                    messagePath: 'storage.error.keyInvalid',
                });
                expect(stat).not.toHaveBeenCalled();
                expect(get).not.toHaveBeenCalled();
            }
        );

        it.each([
            ['an empty scope prefix', ''],
            ['a scope prefix without a trailing slash', 'users/user-1/profile'],
        ])(
            'throws StorageKeyInvalidException for %s without reading the object',
            async (_label, scopePrefix) => {
                const stat = vi.spyOn(publicDisk, 'stat');
                const get = vi.spyOn(publicDisk, 'get');

                await expect(
                    service.verifyUpload(verifiedKey, {
                        ...photoRules,
                        scopePrefix,
                    })
                ).rejects.toMatchObject({
                    statusCode: EnumStorageStatusCodeError.keyInvalid,
                    messagePath: 'storage.error.keyInvalid',
                });
                expect(stat).not.toHaveBeenCalled();
                expect(get).not.toHaveBeenCalled();
            }
        );

        it('throws the translated not-found exception when the uploaded object is missing', async () => {
            const exception = new StorageObjectNotFoundException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);

            await expect(
                service.verifyUpload(verifiedKey, photoRules)
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(
                expect.any(StorageFileNotFoundError)
            );
        });

        it('throws StorageSizeInvalidException and deletes an object over the maximum size', async () => {
            await publicDisk.put(
                verifiedKey,
                Buffer.concat([pngBytes, Buffer.alloc(2048)])
            );

            await expect(
                service.verifyUpload(verifiedKey, photoRules)
            ).rejects.toBeInstanceOf(StorageSizeInvalidException);
            expect(publicDisk.keys()).toEqual([]);
        });

        it('throws StorageSizeInvalidException and deletes an empty object', async () => {
            await publicDisk.put(verifiedKey, Buffer.alloc(0));

            await expect(
                service.verifyUpload(verifiedKey, photoRules)
            ).rejects.toBeInstanceOf(StorageSizeInvalidException);
            expect(publicDisk.keys()).toEqual([]);
        });

        it('throws StorageContentTypeInvalidException and deletes an object whose bytes are not an allowed type', async () => {
            await publicDisk.put(verifiedKey, '<html>not an image</html>', {
                contentType: 'image/png',
            });

            await expect(
                service.verifyUpload(verifiedKey, photoRules)
            ).rejects.toMatchObject({
                statusCode: EnumStorageStatusCodeError.contentTypeInvalid,
                messagePath: 'storage.error.contentTypeInvalid',
            });
            expect(publicDisk.keys()).toEqual([]);
        });

        it('still throws the rejection when deleting the rejected object fails', async () => {
            await publicDisk.put(verifiedKey, '<html>not an image</html>');
            vi.spyOn(publicDisk, 'delete').mockRejectedValue(
                new StorageServiceError({
                    operation: 'delete',
                    code: 'Timeout',
                })
            );

            await expect(
                service.verifyUpload(verifiedKey, photoRules)
            ).rejects.toBeInstanceOf(StorageContentTypeInvalidException);
        });

        it('returns a null etag when the disk reports none', async () => {
            await publicDisk.put(verifiedKey, pngBytes);
            vi.spyOn(publicDisk, 'stat').mockResolvedValue({
                key: verifiedKey,
                size: pngBytes.length,
                contentType: 'image/png',
                lastModified: now,
                metadata: {},
            });

            const result = await service.verifyUpload(verifiedKey, photoRules);

            expect(result.etag).toBeNull();
        });

        it('throws the translated exception when reading the first bytes fails', async () => {
            await publicDisk.put(verifiedKey, pngBytes);
            const exception = new StorageServiceUnavailableException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);
            const error = new StorageServiceError({
                operation: 'get',
                code: 'Timeout',
            });
            vi.spyOn(publicDisk, 'get').mockRejectedValue(error);

            await expect(
                service.verifyUpload(verifiedKey, photoRules)
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(error);
        });

        it('accepts a jpeg object whose key carries the jpg extension', async () => {
            const jpegBytes = Buffer.concat([
                Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
                Buffer.from([0x4a, 0x46, 0x49, 0x46]),
                Buffer.alloc(48, 1),
            ]);
            const jpgKey = 'users/user-1/profile/upload-1.jpg';
            await publicDisk.put(jpgKey, jpegBytes);

            const result = await service.verifyUpload(jpgKey, photoRules);

            expect(result.contentType).toBe('image/jpeg');
        });

        it('throws StorageContentTypeInvalidException, warns and deletes an object whose bytes differ from the type its key extension implies', async () => {
            const warn = vi
                .spyOn(Logger.prototype, 'warn')
                .mockImplementation(() => undefined);
            const mismatchKey = 'users/user-1/profile/upload-1.jpeg';
            await publicDisk.put(mismatchKey, pngBytes);

            await expect(
                service.verifyUpload(mismatchKey, photoRules)
            ).rejects.toMatchObject({
                statusCode: EnumStorageStatusCodeError.contentTypeInvalid,
                messagePath: 'storage.error.contentTypeInvalid',
            });
            expect(publicDisk.keys()).toEqual([]);
            expect(warn).toHaveBeenCalledWith(
                `Rejected upload ${mismatchKey}: invalid content type`
            );
        });

        it('skips the extension comparison when the key extension has no mapping', async () => {
            const unmappedKey = 'users/user-1/profile/upload-1.unmapped';
            await publicDisk.put(unmappedKey, pngBytes);

            const result = await service.verifyUpload(unmappedKey, photoRules);

            expect(result.contentType).toBe('image/png');
            expect(publicDisk.keys()).toEqual([unmappedKey]);
        });

        it('skips the extension comparison when the key has no extension', async () => {
            const bareKey = 'users/user-1/profile/upload-1';
            await publicDisk.put(bareKey, pngBytes);

            const result = await service.verifyUpload(bareKey, photoRules);

            expect(result.contentType).toBe('image/png');
        });

        it('accepts a signature-less format through the feature detector', async () => {
            const templateKey = 'term-policies/privacy/v1/en/upload-1.hbs';
            await publicDisk.put(templateKey, '<p>{{name}}</p>');
            const detect = vi.fn((head: Uint8Array) =>
                head.includes(0) ? null : 'text/x-handlebars-template'
            );

            const result = await service.verifyUpload(templateKey, {
                scopePrefix: 'term-policies/privacy/v1/en/',
                maxSizeInBytes: 1024,
                contentTypes: ['text/x-handlebars-template'],
                detect,
            });

            expect(result.contentType).toBe('text/x-handlebars-template');
            expect(detect).toHaveBeenCalledWith(
                new Uint8Array(Buffer.from('<p>{{name}}</p>'))
            );
        });

        it('rejects a signature-less format the feature detector refuses', async () => {
            const templateKey = 'term-policies/privacy/v1/en/upload-1.hbs';
            await publicDisk.put(
                templateKey,
                Buffer.from([0x3c, 0x70, 0x00, 0x3e])
            );

            await expect(
                service.verifyUpload(templateKey, {
                    scopePrefix: 'term-policies/privacy/v1/en/',
                    maxSizeInBytes: 1024,
                    contentTypes: ['text/x-handlebars-template'],
                    detect: vi.fn().mockReturnValue(null),
                })
            ).rejects.toBeInstanceOf(StorageContentTypeInvalidException);
            expect(publicDisk.keys()).toEqual([]);
        });
    });

    describe('store', () => {
        const templateBytes = Buffer.from('<h1>{{title}}</h1>');

        it('writes the bytes under a new random key in the target scope and returns their metadata', async () => {
            const result = await service.store(
                {
                    visibility: EnumStorageVisibility.public,
                    scopePrefix: 'term-policies/privacy/v1/en/',
                },
                {
                    body: templateBytes,
                    contentType: 'text/x-handlebars-template',
                }
            );

            const stat = await publicDisk.stat(
                'term-policies/privacy/v1/en/id-1.hbs'
            );
            expect(result).toEqual({
                key: 'term-policies/privacy/v1/en/id-1.hbs',
                visibility: EnumStorageVisibility.public,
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
                    visibility: EnumStorageVisibility.public,
                    scopePrefix: 'term-policies/privacy/v1/en/',
                },
                {
                    body: templateBytes,
                    contentType: 'text/x-handlebars-template',
                }
            );

            expect(result.etag).toBeNull();
        });

        it('throws StorageKeyInvalidException without writing for an invalid scope', async () => {
            await expect(
                service.store(
                    {
                        visibility: EnumStorageVisibility.public,
                        scopePrefix: '../escape/',
                    },
                    {
                        body: templateBytes,
                        contentType: 'text/x-handlebars-template',
                    }
                )
            ).rejects.toBeInstanceOf(StorageKeyInvalidException);
            expect(publicDisk.keys()).toEqual([]);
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
                        visibility: EnumStorageVisibility.public,
                        scopePrefix: 'term-policies/privacy/v1/en/',
                    },
                    {
                        body: templateBytes,
                        contentType: 'text/x-handlebars-template',
                    }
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
            visibility: EnumStorageVisibility.public,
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

        it('throws StorageKeyInvalidException for an invalid scope', () => {
            expect(() =>
                service.createUploadEngine(
                    { ...target, scopePrefix: 'users/../admin/' },
                    ['image/png']
                )
            ).toThrow(StorageKeyInvalidException);
        });
    });

    describe('delete', () => {
        it('removes the object from the disk named by its visibility', async () => {
            await publicDisk.put('users/user-1/profile/photo.png', pngBytes);
            await privateDisk.put('users/user-1/profile/photo.png', pngBytes);

            await service.delete({
                key: 'users/user-1/profile/photo.png',
                visibility: EnumStorageVisibility.public,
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
                    visibility: EnumStorageVisibility.public,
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
                    visibility: EnumStorageVisibility.public,
                })
            ).rejects.toBe(exception);
        });
    });

    describe('deleteQuietly', () => {
        it('removes the object from the disk named by its visibility', async () => {
            await privateDisk.put('users/user-1/doc.pdf', 'content');

            await service.deleteQuietly({
                key: 'users/user-1/doc.pdf',
                visibility: EnumStorageVisibility.private,
            });

            expect(privateDisk.keys()).toEqual([]);
        });

        it('logs the key and visibility and resolves when the disk fails', async () => {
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
                    visibility: EnumStorageVisibility.public,
                })
            ).resolves.toBeUndefined();
            expect(logError).toHaveBeenCalledWith(
                error,
                'Failed to delete public storage object users/user-1/profile/photo.png'
            );
        });
    });

    describe('deletePrefix', () => {
        it('removes every object under the prefix across listing pages and nothing else', async () => {
            const keys = buildStorageObjectKeys(1001);
            await Promise.all(
                keys.map(
                    vi.fn().mockImplementation(key => privateDisk.put(key, 'x'))
                )
            );
            await privateDisk.put('term-policies/privacy/v2/en/keep.hbs', 'x');

            await service.deletePrefix(
                EnumStorageVisibility.private,
                'term-policies/privacy/v1/'
            );

            expect(privateDisk.keys()).toEqual([
                'term-policies/privacy/v2/en/keep.hbs',
            ]);
        });

        it('resolves without deleting when nothing is under the prefix', async () => {
            const remove = vi.spyOn(privateDisk, 'delete');

            await service.deletePrefix(
                EnumStorageVisibility.private,
                'term-policies/privacy/v9/'
            );

            expect(remove).not.toHaveBeenCalled();
        });

        it('throws StorageKeyInvalidException for an empty prefix without listing', async () => {
            const list = vi.spyOn(privateDisk, 'list');

            await expect(
                service.deletePrefix(EnumStorageVisibility.private, '')
            ).rejects.toBeInstanceOf(StorageKeyInvalidException);
            expect(list).not.toHaveBeenCalled();
        });

        it('throws the translated exception for a prefix the disk refuses', async () => {
            const exception = new StorageKeyInvalidException();
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(exception);

            await expect(
                service.deletePrefix(
                    EnumStorageVisibility.private,
                    '../escape/'
                )
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(
                expect.any(StorageInvalidKeyError)
            );
        });

        describe('keep', () => {
            it('skips every key listed in keep and removes the rest of the prefix', async () => {
                const prefix = 'users/user-1/profile/';
                await Promise.all([
                    publicDisk.put(`${prefix}a.png`, 'x'),
                    publicDisk.put(`${prefix}b.png`, 'x'),
                    publicDisk.put(`${prefix}c.png`, 'x'),
                ]);

                await service.deletePrefix(
                    EnumStorageVisibility.public,
                    prefix,
                    { keep: [`${prefix}b.png`] }
                );

                expect(publicDisk.keys()).toEqual([`${prefix}b.png`]);
            });
        });

        describe('olderThanMs', () => {
            it('skips an entry modified inside the window and removes an older one', async () => {
                const prefix = 'users/user-1/profile/';
                vi.setSystemTime(new Date(now.getTime() - 2000));
                await publicDisk.put(`${prefix}old.png`, 'x');
                vi.setSystemTime(new Date(now.getTime() - 500));
                await publicDisk.put(`${prefix}young.png`, 'x');
                vi.setSystemTime(now);

                await service.deletePrefix(
                    EnumStorageVisibility.public,
                    prefix,
                    { olderThanMs: 1000 }
                );

                expect(publicDisk.keys()).toEqual([`${prefix}young.png`]);
            });
        });
    });

    describe('sweepUnreferenced', () => {
        const prefix = 'users/user-1/profile/';
        const doubleTtlMs = signedUploadExpiresInMs * 2;

        it('removes an old unreferenced object and keeps the referenced one', async () => {
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}old.png`,
                doubleTtlMs + 1000
            );
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}current.png`,
                doubleTtlMs + 1000
            );

            await service.sweepUnreferenced(
                EnumStorageVisibility.public,
                prefix,
                [`${prefix}current.png`]
            );

            expect(publicDisk.keys()).toEqual([`${prefix}current.png`]);
        });

        it('keeps an unreferenced object younger than twice the signed upload lifetime', async () => {
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}pending.png`,
                doubleTtlMs - 1000
            );

            await service.sweepUnreferenced(
                EnumStorageVisibility.public,
                prefix,
                []
            );

            expect(publicDisk.keys()).toEqual([`${prefix}pending.png`]);
        });

        it('leaves both objects when two completions interleave and each is still inside the window', async () => {
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}first.png`,
                5000
            );
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}second.png`,
                1000
            );

            await service.sweepUnreferenced(
                EnumStorageVisibility.public,
                prefix,
                [`${prefix}second.png`]
            );

            expect(publicDisk.keys()).toEqual([
                `${prefix}first.png`,
                `${prefix}second.png`,
            ]);
        });

        it('removes every old object when nothing is referenced', async () => {
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}old-1.png`,
                doubleTtlMs + 1000
            );
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}old-2.png`,
                doubleTtlMs + 1000
            );

            await service.sweepUnreferenced(
                EnumStorageVisibility.public,
                prefix,
                []
            );

            expect(publicDisk.keys()).toEqual([]);
        });

        it('resolves instead of throwing when the store fails', async () => {
            await putStorageObjectAt(
                publicDisk,
                now,
                `${prefix}old.png`,
                doubleTtlMs + 1000
            );
            vi.spyOn(storageErrorUtil, 'translate').mockReturnValue(
                new StorageServiceUnavailableException(new Error('down'))
            );
            vi.spyOn(publicDisk, 'delete').mockRejectedValue(
                new StorageServiceError({
                    operation: 'delete',
                    code: 'Timeout',
                })
            );

            await expect(
                service.sweepUnreferenced(
                    EnumStorageVisibility.public,
                    prefix,
                    []
                )
            ).resolves.toBeUndefined();
        });

        it('resolves instead of throwing for an empty prefix', async () => {
            await expect(
                service.sweepUnreferenced(EnumStorageVisibility.public, '', [])
            ).resolves.toBeUndefined();
        });
    });

    describe('probe', () => {
        it('resolves when the disk answers a one-entry listing', async () => {
            const list = vi.spyOn(publicDisk, 'list');

            await expect(
                service.probe(EnumStorageVisibility.public)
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
                service.probe(EnumStorageVisibility.private)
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

            await expect(
                service.probe(EnumStorageVisibility.private)
            ).rejects.toBe(exception);
            expect(storageErrorUtil.translate).toHaveBeenCalledWith(error);
        });
    });
    describe('stat', () => {
        it('returns provider-neutral metadata from the public disk', async () => {
            await publicDisk.put(verifiedKey, pngBytes, {
                contentType: 'image/png',
            });
            const asset = await service.stat({
                key: verifiedKey,
                visibility: EnumStorageVisibility.public,
            });
            expect(asset).toMatchObject({
                key: verifiedKey,
                visibility: EnumStorageVisibility.public,
                size: pngBytes.length,
                contentType: 'image/png',
            });
        });
    });

    describe('readBytes', () => {
        it('reads only the requested leading bytes of a private object', async () => {
            await privateDisk.put(
                'exports/users/file.csv',
                Buffer.from('name,email'),
                { contentType: 'text/csv' }
            );
            const head = await service.readBytes(
                {
                    key: 'exports/users/file.csv',
                    visibility: EnumStorageVisibility.private,
                },
                4
            );
            expect(head).toEqual(Buffer.from('name'));
        });
    });
});
