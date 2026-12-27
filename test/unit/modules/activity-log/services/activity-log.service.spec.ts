import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import type { IRequestLog } from '@common/request/interfaces/request.interface';
import {
    EnumActivityLogAction,
    EnumStorageDisk,
} from '@generated/prisma-client/client';
import type { UserAgent } from '@generated/prisma-client/client';
import { ActivityLogService } from '@modules/activity-log/services/activity-log.service';
import type { IActivityLogCreate } from '@modules/activity-log/interfaces/activity-log.interface';
import { ActivityLogRepository } from '@modules/activity-log/repositories/activity-log.repository';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { buildActivityLog } from '@test/unit/helpers/test.unit.activity-log.helper';

describe('ActivityLogService', () => {
    const activityLogRepository: MockProxy<ActivityLogRepository> =
        mock<ActivityLogRepository>();
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const retentionInMs = 31536000000;
    const now = new Date('2027-01-01T00:00:00.000Z');

    const userAgent: UserAgent = {
        ua: null,
        browser: null,
        cpu: { architecture: null },
        device: { type: null, vendor: null, model: null },
        engine: { name: null, version: null },
        os: { name: null, version: null },
    };
    const requestLog: IRequestLog = {
        userAgent,
        ipAddress: '127.0.0.1',
        geoLocation: null,
    };

    let service: ActivityLogService;

    beforeAll(() => {
        vi.useFakeTimers();
        vi.setSystemTime(now);
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ActivityLogService,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        ...TestUnitKitConfigValues,
                        'activityLog.retentionInMs': retentionInMs,
                    }),
                },
                ...TestUnitKitProviders,
                {
                    provide: ActivityLogRepository,
                    useValue: activityLogRepository,
                },
                {
                    provide: StorageObjectService,
                    useValue: storageObjectService,
                },
            ],
        }).compile();

        service = module.get(ActivityLogService);
    });

    describe('createMany', () => {
        it('writes the rows through the repository', async () => {
            const rows: IActivityLogCreate[] = [
                {
                    id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
                    userId: 'user-1',
                    createdBy: 'creator-1',
                    workspaceId: null,
                    apiKeyId: 'api-key-1',
                    action: EnumActivityLogAction.userLoggedInWithCredential,
                    description: 'Description',
                    requestLog,
                    metadata: {},
                    createdAt,
                },
            ];

            await service.createMany(rows);

            expect(activityLogRepository.createMany).toHaveBeenCalledWith(rows);
        });
    });

    describe('purgeExpired', () => {
        it('deletes the entries created before now minus the retention and returns the count', async () => {
            const threshold = new Date('2026-01-01T00:00:00.000Z');
            activityLogRepository.deleteExpiredBefore.mockResolvedValue(6);

            await expect(service.purgeExpired()).resolves.toBe(6);

            expect(
                activityLogRepository.deleteExpiredBefore
            ).toHaveBeenCalledWith(threshold);
        });
    });

    describe('getListOffsetByUser', () => {
        it('delegates to the repository and returns its page', async () => {
            const pagination = { skip: 0, limit: 20, orderBy: [] };
            const page = {
                type: EnumPaginationType.offset as const,
                count: 0,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 1,
                data: [],
            };
            activityLogRepository.findUserScopedWithPaginationOffset.mockResolvedValue(
                page
            );

            const result = await service.getListOffsetByUser(
                'user-1',
                pagination
            );

            expect(result).toBe(page);
            expect(
                activityLogRepository.findUserScopedWithPaginationOffset
            ).toHaveBeenCalledWith('user-1', pagination);
        });
    });

    describe('getListOffsetByApiKey', () => {
        it('delegates to the repository and returns its page', async () => {
            const pagination = { skip: 0, limit: 20, orderBy: [] };
            const page = {
                type: EnumPaginationType.offset as const,
                count: 0,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 1,
                data: [],
            };
            activityLogRepository.findByApiKeyWithPaginationOffset.mockResolvedValue(
                page
            );

            const result = await service.getListOffsetByApiKey(
                'api-key-1',
                pagination
            );

            expect(result).toBe(page);
            expect(
                activityLogRepository.findByApiKeyWithPaginationOffset
            ).toHaveBeenCalledWith('api-key-1', pagination);
        });
    });

    describe('getListCursorByUser', () => {
        it('delegates to the repository and returns its page', async () => {
            const pagination = {
                limit: 20,
                orderBy: [],
                fingerprint: 'aaaaaaaaaaaaaaaa',
            };
            const page = {
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: false,
                data: [],
            };
            activityLogRepository.findUserScopedWithPaginationCursor.mockResolvedValue(
                page
            );

            const result = await service.getListCursorByUser(
                'user-1',
                pagination
            );

            expect(result).toBe(page);
            expect(
                activityLogRepository.findUserScopedWithPaginationCursor
            ).toHaveBeenCalledWith('user-1', pagination);
        });
    });

    describe('getListOffsetByWorkspace', () => {
        it('delegates to the repository and returns its page', async () => {
            const pagination = { skip: 0, limit: 20, orderBy: [] };
            const page = {
                type: EnumPaginationType.offset as const,
                count: 0,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 1,
                data: [],
            };
            activityLogRepository.findByWorkspaceWithPaginationOffset.mockResolvedValue(
                page
            );

            const result = await service.getListOffsetByWorkspace(
                'workspace-1',
                'user-1',
                pagination
            );

            expect(result).toBe(page);
            expect(
                activityLogRepository.findByWorkspaceWithPaginationOffset
            ).toHaveBeenCalledWith('workspace-1', 'user-1', pagination);
        });
    });

    describe('getListCursorByWorkspace', () => {
        it('delegates to the repository and returns its page', async () => {
            const pagination = {
                limit: 20,
                orderBy: [],
                fingerprint: 'aaaaaaaaaaaaaaaa',
            };
            const page = {
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: false,
                data: [],
            };
            activityLogRepository.findByWorkspaceWithPaginationCursor.mockResolvedValue(
                page
            );

            const result = await service.getListCursorByWorkspace(
                'workspace-1',
                null,
                pagination
            );

            expect(result).toBe(page);
            expect(
                activityLogRepository.findByWorkspaceWithPaginationCursor
            ).toHaveBeenCalledWith('workspace-1', null, pagination);
        });
    });

    describe('toViewList', () => {
        it('replaces each user photo with its asset view and keeps every other field', () => {
            const base = buildActivityLog('log-photo', 'user-1');
            const photo = {
                key: 'users/photo.png',
                disk: EnumStorageDisk.public,
                contentType: 'image/png',
                size: 64,
                etag: null,
            };
            const view = {
                key: photo.key,
                contentType: photo.contentType,
                size: photo.size,
                url: 'https://cdn.example.com/users/photo.png',
            };
            const withPhoto = { ...base, user: { ...base.user, photo } };
            const withoutPhoto = buildActivityLog('log-null', 'user-1');
            storageObjectService.toAssetView
                .mockReturnValueOnce(view)
                .mockReturnValueOnce(null);

            const result = service.toViewList([withPhoto, withoutPhoto]);

            expect(storageObjectService.toAssetView).toHaveBeenNthCalledWith(
                1,
                photo
            );
            expect(storageObjectService.toAssetView).toHaveBeenNthCalledWith(
                2,
                null
            );
            expect(result).toEqual([
                { ...withPhoto, user: { ...withPhoto.user, photo: view } },
                {
                    ...withoutPhoto,
                    user: { ...withoutPhoto.user, photo: null },
                },
            ]);
        });
    });
});
