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
import type { SessionSharedListRequestDto } from '@modules/session/dtos/request/session.shared-list.request.dto';
import type { ISessionList } from '@modules/session/interfaces/session.interface';
import { SessionService } from '@modules/session/services/session.service';
import { SessionGetListCursorUseCase } from '@modules/session/use-cases/session.get-list-cursor.use-case';
import {
    buildUser,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('SessionGetListCursorUseCase', () => {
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
    const userContext = buildUserContext(
        buildUser('user-1', 'user@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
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
    let useCase: SessionGetListCursorUseCase;

    beforeEach(async () => {
        objectStorageService.toAssetResponse.mockReturnValue(resolvedPhoto);
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                SessionGetListCursorUseCase,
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
        useCase = module.get(SessionGetListCursorUseCase);
    });

    describe('execute', () => {
        it('resolves both embedded photos and preserves null revokers and pagination', async () => {
            const revoked = { ...session, revokedBy: userRef };
            const pagination = {
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: true,
                cursor: 'next',
                data: [revoked, session],
            };
            sessionService.getListCursor.mockResolvedValue(pagination);
            const result = await useCase.execute(authContext, {});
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
            sessionService.getListCursor.mockResolvedValue({
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: true,
                cursor: 'next',
                data: [{ ...session, user, revokedBy: user }],
            });
            const result = await useCase.execute(authContext, {});
            expect(result.data[0]).toMatchObject({
                user: { photo: null },
                revokedBy: { photo: null },
            });
            expect(objectStorageService.toAssetResponse).toHaveBeenCalledWith(
                null
            );
        });

        it('delegates to the domain with the cursor pagination params', async () => {
            const query: SessionSharedListRequestDto = {};
            const params = {
                limit: 20,
                orderBy: [{ createdAt: 'desc' }],
                fingerprint: '90377cf9751d9bed',
            };
            const storePatch = {
                perPage: 20,
                orderBy: 'latest',
                availableSearch: [],
                availableOrderBy: ['latest'],
            };
            const paginationResult: IResponsePaginationReturn<ISessionList> = {
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: false,
                data: [],
            };
            sessionService.getListCursor.mockResolvedValue(paginationResult);

            const result = await useCase.execute(authContext, query);

            expect(result).toEqual({
                data: [],
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: false,
            });
            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                storePatch
            );
            expect(sessionService.getListCursor).toHaveBeenCalledWith(
                authContext.userId,
                params
            );
        });
    });
});
