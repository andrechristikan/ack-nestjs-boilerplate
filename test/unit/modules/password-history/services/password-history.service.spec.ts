import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { HelperHashService } from '@common/helper/services/helper.hash.service';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import type {
    IPaginationQueryCursorParams,
    IPaginationQueryOffsetParams,
} from '@common/pagination/interfaces/pagination.interface';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { PasswordHistory } from '@generated/prisma-client/client';
import {
    EnumPasswordHistoryType,
    EnumStorageDisk,
} from '@generated/prisma-client/client';
import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { buildUser } from '@test/unit/helpers/test.unit.request.helper';
import { PasswordHistoryService } from '@modules/password-history/services/password-history.service';
import type {
    IPasswordHistoryCreate,
    IPasswordHistoryList,
} from '@modules/password-history/interfaces/password-history.interface';
import { PasswordHistoryRepository } from '@modules/password-history/repositories/password-history.repository';
import { EnumPasswordHistoryStatusCodeError } from '@modules/password-history/enums/password-history.status-code.enum';

describe('PasswordHistoryService', () => {
    const passwordHistoryRepository: MockProxy<PasswordHistoryRepository> =
        mock<PasswordHistoryRepository>();
    const storageObjectService: MockProxy<StorageObjectService> =
        mock<StorageObjectService>();
    const now = new Date('2026-03-01T00:00:00.000Z');
    let service: PasswordHistoryService;
    let helperHashService: HelperHashService;

    beforeAll(() => {
        vi.useFakeTimers();
        vi.setSystemTime(now);
    });

    afterAll(() => {
        vi.useRealTimers();
    });

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                PasswordHistoryService,
                {
                    provide: PasswordHistoryRepository,
                    useValue: passwordHistoryRepository,
                },
                {
                    provide: StorageObjectService,
                    useValue: storageObjectService,
                },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService({
                        ...TestUnitKitConfigValues,
                        'auth.password.periodInDays': 90,
                    }),
                },
            ],
        }).compile();
        service = module.get(PasswordHistoryService);
        helperHashService = module.get(HelperHashService);
    });

    describe('getListOffsetByAdmin', () => {
        it('returns the offset-paginated list from the repository', async () => {
            const pagination: IPaginationQueryOffsetParams = {
                skip: 0,
                limit: 20,
                orderBy: [],
            };
            const paginationResult: IResponsePaginationReturn<IPasswordHistoryList> =
                {
                    type: EnumPaginationType.offset,
                    count: 0,
                    perPage: 20,
                    page: 1,
                    totalPage: 0,
                    hasNext: false,
                    hasPrevious: false,
                    data: [],
                };
            passwordHistoryRepository.findWithPaginationOffsetByAdmin.mockResolvedValue(
                paginationResult
            );

            const result = await service.getListOffsetByAdmin(
                'user-id',
                pagination
            );

            expect(result).toBe(paginationResult);
            expect(
                passwordHistoryRepository.findWithPaginationOffsetByAdmin
            ).toHaveBeenCalledWith('user-id', pagination);
        });
    });

    describe('getListCursor', () => {
        it('returns the cursor-paginated list from the repository', async () => {
            const pagination: IPaginationQueryCursorParams = {
                fingerprint: 'aaaaaaaaaaaaaaaa',
                limit: 20,
                orderBy: [],
            };
            const paginationResult: IResponsePaginationReturn<IPasswordHistoryList> =
                {
                    type: EnumPaginationType.cursor,
                    perPage: 20,
                    hasNext: false,
                    data: [],
                };
            passwordHistoryRepository.findWithPaginationCursor.mockResolvedValue(
                paginationResult
            );

            const result = await service.getListCursor('user-id', pagination);

            expect(result).toBe(paginationResult);
            expect(
                passwordHistoryRepository.findWithPaginationCursor
            ).toHaveBeenCalledWith('user-id', pagination);
        });
    });

    describe('toViewList', () => {
        it('replaces each user photo with its asset view and keeps every other field', () => {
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
            const withPhoto: IPasswordHistoryList = {
                id: 'history-1',
                userId: 'user-id',
                type: EnumPasswordHistoryType.admin,
                expiredAt: new Date('2026-01-01T00:00:00.000Z'),
                createdAt: new Date('2026-01-01T00:00:00.000Z'),
                createdBy: 'user-id',
                user: { ...buildUser('user-id', 'user-id@example.com'), photo },
            };
            const withoutPhoto: IPasswordHistoryList = {
                ...withPhoto,
                id: 'history-2',
                user: { ...withPhoto.user, photo: null },
            };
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

    describe('createInTx', () => {
        it('creates the password history row inside the transaction', async () => {
            const tx: MockProxy<IDatabaseTransactionClient> =
                mock<IDatabaseTransactionClient>();
            const expiredAt = new Date('2024-02-01T00:00:00.000Z');
            const createdAt = new Date('2024-01-01T00:00:00.000Z');
            const created: PasswordHistory = {
                id: 'history-id',
                userId: 'user-id',
                password: 'hashed',
                type: EnumPasswordHistoryType.admin,
                expiredAt,
                createdAt,
                createdBy: 'admin-id',
            };
            passwordHistoryRepository.createInTx.mockResolvedValue(created);

            const result = await service.createInTx(
                tx,
                'user-id',
                'hashed',
                EnumPasswordHistoryType.admin,
                expiredAt,
                createdAt,
                'admin-id'
            );

            expect(result).toBe(created);
            expect(passwordHistoryRepository.createInTx).toHaveBeenCalledWith(
                tx,
                'user-id',
                'hashed',
                EnumPasswordHistoryType.admin,
                expiredAt,
                createdAt,
                'admin-id'
            );
        });
    });

    describe('createManyInTx', () => {
        const tx: MockProxy<IDatabaseTransactionClient> =
            mock<IDatabaseTransactionClient>();
        const entries: IPasswordHistoryCreate[] = [
            {
                userId: 'user-one',
                password: 'hashed-one',
                type: EnumPasswordHistoryType.admin,
                expiredAt: new Date('2024-02-01T00:00:00.000Z'),
                createdAt: new Date('2024-01-01T00:00:00.000Z'),
                createdBy: 'admin-id',
            },
            {
                userId: 'user-two',
                password: 'hashed-two',
                type: EnumPasswordHistoryType.admin,
                expiredAt: new Date('2024-02-01T00:00:00.000Z'),
                createdAt: new Date('2024-01-01T00:00:00.000Z'),
                createdBy: 'admin-id',
            },
        ];

        it('writes every entry in one repository statement', async () => {
            await service.createManyInTx(tx, entries);

            expect(
                passwordHistoryRepository.createManyInTx
            ).toHaveBeenCalledTimes(1);
            expect(
                passwordHistoryRepository.createManyInTx
            ).toHaveBeenCalledWith(tx, entries);
        });

        it('issues no statement for an empty list', async () => {
            await service.createManyInTx(tx, []);

            expect(
                passwordHistoryRepository.createManyInTx
            ).not.toHaveBeenCalled();
        });
    });

    describe('removeByUserInTx', () => {
        it('deletes the user histories on the same transaction', async () => {
            const tx: MockProxy<IDatabaseTransactionClient> =
                mock<IDatabaseTransactionClient>();

            await service.removeByUserInTx(tx, 'user-id');

            expect(
                passwordHistoryRepository.deleteManyByUserInTx
            ).toHaveBeenCalledWith(tx, 'user-id');
        });
    });

    describe('purgeExpired', () => {
        it('deletes the histories past their reuse period at now and returns the count', async () => {
            passwordHistoryRepository.deleteExpiredBefore.mockResolvedValue(5);

            await expect(service.purgeExpired()).resolves.toBe(5);

            expect(
                passwordHistoryRepository.deleteExpiredBefore
            ).toHaveBeenCalledWith(now);
        });
    });

    describe('assertNew', () => {
        const history: PasswordHistory = {
            id: 'history-id',
            userId: 'user-id',
            password: 'hashed-old',
            type: EnumPasswordHistoryType.profile,
            expiredAt: new Date('2026-06-01T00:00:00.000Z'),
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            createdBy: 'user-id',
        };

        it('passes when the new password repeats no history entry', async () => {
            passwordHistoryRepository.findActiveUser.mockResolvedValue([
                history,
            ]);
            const compare = vi
                .spyOn(helperHashService, 'argon2Compare')
                .mockResolvedValue(false);

            await expect(
                service.assertNew('user-id', 'new-password')
            ).resolves.toBeUndefined();
            expect(compare).toHaveBeenCalledWith('new-password', 'hashed-old');
        });

        it('passes without comparing when the user has no active history', async () => {
            passwordHistoryRepository.findActiveUser.mockResolvedValue([]);
            const compare = vi.spyOn(helperHashService, 'argon2Compare');

            await expect(
                service.assertNew('user-id', 'new-password')
            ).resolves.toBeUndefined();
            expect(compare).not.toHaveBeenCalled();
        });

        it('compares the new password with every history entry and throws when any matches', async () => {
            passwordHistoryRepository.findActiveUser.mockResolvedValue([
                history,
                { ...history, id: 'history-id-2', password: 'hashed-older' },
            ]);
            const compare = vi
                .spyOn(helperHashService, 'argon2Compare')
                .mockResolvedValueOnce(false)
                .mockResolvedValueOnce(true);

            await expect(
                service.assertNew('user-id', 'old-password')
            ).rejects.toMatchObject({
                module: 'passwordHistory',
                statusCode: EnumPasswordHistoryStatusCodeError.mustNew,
            });
            expect(compare).toHaveBeenCalledTimes(2);
            expect(compare).toHaveBeenCalledWith(
                'old-password',
                'hashed-older'
            );
        });

        it('throws PasswordHistoryMustNewException with the period when the new password repeats a history entry', async () => {
            passwordHistoryRepository.findActiveUser.mockResolvedValue([
                history,
            ]);
            vi.spyOn(helperHashService, 'argon2Compare').mockResolvedValue(
                true
            );

            await expect(
                service.assertNew('user-id', 'old-password')
            ).rejects.toMatchObject({
                module: 'passwordHistory',
                statusCode: EnumPasswordHistoryStatusCodeError.mustNew,
                messageProperties: { period: 90 },
            });
        });
    });
});
