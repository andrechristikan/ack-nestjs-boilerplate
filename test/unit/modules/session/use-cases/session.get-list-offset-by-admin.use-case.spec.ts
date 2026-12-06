import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { EnumStorageVisibility } from '@generated/prisma-client/client';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { SessionAdminListRequestDto } from '@modules/session/dtos/request/session.admin-list.request.dto';
import type { ISessionList } from '@modules/session/interfaces/session.interface';
import { SessionService } from '@modules/session/services/session.service';
import { SessionGetListOffsetByAdminUseCase } from '@modules/session/use-cases/session.get-list-offset-by-admin.use-case';

describe('SessionGetListOffsetByAdminUseCase', () => {
    const sessionService: MockProxy<SessionService> = mock<SessionService>();
    const objectStorageService: MockProxy<ObjectStorageService> =
        mock<ObjectStorageService>();
    const photo = {
        key: 'users/photo.jpg',
        visibility: EnumStorageVisibility.public,
        contentType: 'image/jpeg',
        size: 123,
        etag: null,
    };
    const resolvedPhoto = {
        key: photo.key,
        visibility: photo.visibility,
        contentType: photo.contentType,
        url: 'https://cdn.example.com/users/photo.jpg',
    };
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const userRef = {
        id: 'user-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt: createdAt,
        updatedBy: 'user-1',
        deletedAt: null,
        deletedBy: null,
        name: 'Jane Doe',
        username: 'jane',
        photo,
    };
    const session: ISessionList = {
        id: 'session-1',
        createdAt,
        createdBy: 'user-1',
        updatedAt: createdAt,
        updatedBy: 'user-1',
        userId: 'user-1',
        user: userRef,
        deviceOwnershipId: 'device-1',
        ipAddress: null,
        userAgent: {
            ua: 'Mozilla/5.0',
            browser: { name: null, version: null, major: null, type: null },
            cpu: { architecture: null },
            device: { type: null, vendor: null, model: null },
            engine: { name: null, version: null },
            os: { name: null, version: null },
        },
        geoLocation: null,
        expiredAt: createdAt,
        revokedAt: null,
        isRevoked: false,
        revokedById: null,
        revokedBy: null,
    };
    let useCase: SessionGetListOffsetByAdminUseCase;

    beforeEach(async () => {
        objectStorageService.toAssetResponse.mockReturnValue(resolvedPhoto);
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                SessionGetListOffsetByAdminUseCase,
                { provide: SessionService, useValue: sessionService },
                ...TestUnitKitProviders,
                {
                    provide: ObjectStorageService,
                    useValue: objectStorageService,
                },
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                {
                    provide: RequestStoreService,
                    useValue: requestStoreService,
                },
            ],
        }).compile();
        useCase = module.get(SessionGetListOffsetByAdminUseCase);
    });

    describe('execute', () => {
        it('resolves both embedded photos and preserves null revokers and pagination', async () => {
            const revoked = { ...session, revokedBy: userRef };
            const pagination = {
                type: EnumPaginationType.offset,
                count: 2,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 1,
                data: [revoked, session],
            };
            sessionService.getListOffsetByAdmin.mockResolvedValue(pagination);
            const result = await useCase.execute('user-1', {});
            expect(result).toEqual({
                ...pagination,
                data: [
                    {
                        ...revoked,
                        user: { ...userRef, photo: resolvedPhoto },
                        revokedBy: { ...userRef, photo: resolvedPhoto },
                    },
                    { ...session, user: { ...userRef, photo: resolvedPhoto } },
                ],
            });
            expect(objectStorageService.toAssetResponse).toHaveBeenCalledWith(
                photo
            );
            expect(objectStorageService.toAssetResponse).toHaveBeenCalledTimes(
                4
            );
        });
        it('preserves null embedded photos', async () => {
            objectStorageService.toAssetResponse.mockReturnValue(null);
            const user = { ...userRef, photo: null };
            sessionService.getListOffsetByAdmin.mockResolvedValue({
                type: EnumPaginationType.offset,
                count: 2,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 1,
                data: [{ ...session, user, revokedBy: user }],
            });
            const result = await useCase.execute('user-1', {});
            expect(result.data[0]).toMatchObject({
                user: { photo: null },
                revokedBy: { photo: null },
            });
            expect(objectStorageService.toAssetResponse).toHaveBeenCalledWith(
                null
            );
        });

        it('merges no revoked filter into the store when the query carries none', async () => {
            const query: SessionAdminListRequestDto = {};
            const params = {
                limit: 20,
                skip: 0,
                orderBy: [{ createdAt: 'desc' }],
            };
            const storePatch = {
                page: 1,
                perPage: 20,
                orderBy: 'latest',
                availableSearch: [],
                availableOrderBy: ['latest', 'recentlyUpdated'],
            };
            const paginationResult: IResponsePaginationReturn<ISessionList> = {
                type: EnumPaginationType.offset,
                count: 0,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 0,
                data: [],
            };
            sessionService.getListOffsetByAdmin.mockResolvedValue(
                paginationResult
            );

            const result = await useCase.execute('user-1', query);

            expect(result).toEqual({
                data: [],
                type: EnumPaginationType.offset,
                count: 0,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 0,
            });
            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                { ...storePatch, filters: {} }
            );
            expect(sessionService.getListOffsetByAdmin).toHaveBeenCalledWith(
                'user-1',
                params,
                undefined
            );
        });

        it('merges the revoked filter into the store when the query carries one', async () => {
            const query: SessionAdminListRequestDto = { isRevoked: true };
            const params = {
                limit: 20,
                skip: 0,
                orderBy: [{ createdAt: 'desc' }],
            };
            const storePatch = {
                page: 1,
                perPage: 20,
                orderBy: 'latest',
                availableSearch: [],
                availableOrderBy: ['latest', 'recentlyUpdated'],
            };
            sessionService.getListOffsetByAdmin.mockResolvedValue({
                type: EnumPaginationType.offset,
                count: 0,
                perPage: 20,
                hasNext: false,
                hasPrevious: false,
                page: 1,
                totalPage: 0,
                data: [],
            });

            await useCase.execute('user-1', query);

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                { ...storePatch, filters: { isRevoked: true } }
            );
            expect(sessionService.getListOffsetByAdmin).toHaveBeenCalledWith(
                'user-1',
                params,
                { isRevoked: { equals: true } }
            );
        });
    });
});
