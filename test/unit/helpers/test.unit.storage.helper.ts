import { PassThrough, Readable } from 'node:stream';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import type { HttpArgumentsHost } from '@nestjs/common/interfaces/features/arguments-host.interface.js';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import type {
    InMemoryDisk,
    StoredUpload,
    UploadStorageEngine,
} from '@nestjs/storage';
import { mock } from 'vitest-mock-extended';
import { StoredUpload as StoredUploadDecorator } from '@common/storage/decorators/storage.decorator';
import { StorageLocalDriverGuard } from '@common/storage/guards/storage.local-driver.guard';
import type { ObjectStorageService } from '@common/storage/services/storage.object.service';
import type { EnumStorageDriver } from '@common/storage/enums/storage.enum';
import type { IRequestApp } from '@common/request/interfaces/request.interface';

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
export function extractStorageUploadFactory(): (
    data: unknown,
    ctx: unknown
) => unknown {
    const target = { constructor: vi.fn() };
    StoredUploadDecorator()(target, 'handler', 0);

    const args = Reflect.getMetadata(
        ROUTE_ARGS_METADATA,
        target.constructor,
        'handler'
    );
    const key = Object.keys(args).at(0);
    if (key === undefined) {
        throw new Error('Missing parameter decorator metadata');
    }

    return args[key].factory;
}
export function buildStorageUploadRequest(
    parts: { field: string; filename: string | null; body: Buffer }[]
): IRequestApp {
    const boundary = 'storage-spec-boundary';
    const chunks = parts.flatMap(({ field, filename, body }) => {
        const disposition = filename
            ? `form-data; name="${field}"; filename="${filename}"`
            : `form-data; name="${field}"`;

        return [
            Buffer.from(
                `--${boundary}\r\nContent-Disposition: ${disposition}\r\nContent-Type: image/png\r\n\r\n`
            ),
            body,
            Buffer.from('\r\n'),
        ];
    });
    const payload = Buffer.concat([
        ...chunks,
        Buffer.from(`--${boundary}--\r\n`),
    ]);
    const stream = new PassThrough();
    stream.end(payload);

    return Object.assign(stream, {
        headers: {
            'content-type': `multipart/form-data; boundary=${boundary}`,
            'content-length': String(payload.length),
        },
        user: { userId: 'user-1' },
    }) as unknown as IRequestApp;
}

export function buildStorageUploadContext(
    request: IRequestApp
): ExecutionContext {
    const http = mock<HttpArgumentsHost>();
    http.getRequest.mockReturnValue(request);
    http.getResponse.mockReturnValue({});
    const context = mock<ExecutionContext>();
    context.switchToHttp.mockReturnValue(http);
    context.getHandler.mockReturnValue(vi.fn());

    return context;
}

export async function handleStorageUploadFile(
    engine: ReturnType<ObjectStorageService['createUploadEngine']>,
    bytes: Buffer
): Promise<Partial<StoredUpload> | undefined> {
    return new Promise((resolve, reject) => {
        engine._handleFile(
            {},
            {
                fieldname: 'photo',
                originalname: 'photo.jpg',
                mimetype: 'image/jpeg',
                stream: Readable.from([bytes]),
            },
            (error, info) => (error ? reject(error) : resolve(info))
        );
    });
}

export function buildStorageFailingUploadEngine(
    exception: Error
): UploadStorageEngine {
    return {
        _handleFile: (_req, _file, callback) => callback(exception),
        _removeFile: (_req, _file, callback) => callback(null),
    };
}
export function buildStorageUploadEngineWithoutEtag(): UploadStorageEngine {
    return {
        _handleFile: (_req, file, callback) => {
            file.stream.resume();
            file.stream.on('end', () =>
                callback(null, {
                    key: 'users/user-1/profile/upload-1.png',
                    size: 64,
                    contentType: 'image/png',
                })
            );
        },
        _removeFile: (_req, _file, callback) => callback(null),
    };
}
export async function putStorageObjectAt(
    disk: InMemoryDisk,
    now: Date,
    key: string,
    ageInMs: number
): Promise<void> {
    vi.setSystemTime(new Date(now.getTime() - ageInMs));
    await disk.put(key, 'x');
    vi.setSystemTime(now);
}
export function buildStorageObjectKeys(count: number): string[] {
    return Array.from(
        { length: count },
        (_value, index) => `term-policies/privacy/v1/en/object-${index}.hbs`
    );
}
export async function buildPendingStoragePromise<T>(): Promise<T> {
    return new Promise(() => {});
}

export async function stubStorageRealDiskConstructors(): Promise<void> {
    const actual =
        await vi.importActual<typeof import('@nestjs/storage')>(
            '@nestjs/storage'
        );
    const doubled = await import('@nestjs/storage');
    vi.mocked(doubled.LocalDisk).mockImplementation(function (options) {
        return new actual.LocalDisk(options);
    });
    vi.mocked(doubled.S3Disk).mockImplementation(function (options) {
        return new actual.S3Disk(options);
    });
}
