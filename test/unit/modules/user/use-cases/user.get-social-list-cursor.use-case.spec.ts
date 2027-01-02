import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { EnumUserSocialProvider } from '@generated/prisma-client/client';
import type { UserSocialListRequestDto } from '@modules/user/dtos/request/user.social-list.request.dto';
import type { IUserSocialList } from '@modules/user/interfaces/user.interface';
import { UserSocialService } from '@modules/user/services/user.social.service';
import { UserGetSocialListCursorUseCase } from '@modules/user/use-cases/user.get-social-list-cursor.use-case';
import { buildAuthJwtAccessContext } from '@test/unit/helpers/test.unit.request.helper';

describe('UserGetSocialListCursorUseCase', () => {
    const userSocialService: MockProxy<UserSocialService> =
        mock<UserSocialService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();
    const authContext = buildAuthJwtAccessContext('user-bramble');
    const createdAt: Date = new Date('2026-01-01T00:00:00.000Z');
    const row: IUserSocialList = {
        id: 'social-bramble',
        provider: EnumUserSocialProvider.socialGoogle,
        createdAt,
        updatedAt: createdAt,
    };
    let useCase: UserGetSocialListCursorUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                UserGetSocialListCursorUseCase,
                { provide: UserSocialService, useValue: userSocialService },
                ...TestUnitKitProviders,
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

        useCase = module.get(UserGetSocialListCursorUseCase);
    });

    describe('execute', () => {
        it('merges the pagination store and returns the page of the caller', async () => {
            const query: UserSocialListRequestDto = {};
            const page = {
                type: EnumPaginationType.cursor as const,
                perPage: 20,
                hasNext: false,
                data: [row],
            };
            userSocialService.getListCursor.mockResolvedValue(page);

            const result = await useCase.execute(authContext, query);

            expect(result).toBe(page);
            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                {
                    perPage: 20,
                    orderBy: 'latest',
                    availableSearch: [],
                    availableOrderBy: ['latest'],
                }
            );
            expect(userSocialService.getListCursor).toHaveBeenCalledWith(
                'user-bramble',
                {
                    limit: 20,
                    orderBy: [{ createdAt: 'desc' }],
                    fingerprint: expect.stringMatching(/^[0-9a-f]{16}$/),
                }
            );
        });
    });
});
