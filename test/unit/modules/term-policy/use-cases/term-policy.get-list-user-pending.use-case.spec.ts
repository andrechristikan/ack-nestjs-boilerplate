import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { EnumTermPolicyType } from '@generated/prisma-client/client';
import type { TermPolicyPendingListRequestDto } from '@modules/term-policy/dtos/request/term-policy.pending-list.request.dto';
import type { ITermPolicyRef } from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyAcceptanceService } from '@modules/term-policy/services/term-policy.acceptance.service';
import { TermPolicyGetListUserPendingUseCase } from '@modules/term-policy/use-cases/term-policy.get-list-user-pending.use-case';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import {
    buildUser,
    buildUserContext,
    buildAuthJwtAccessContext,
} from '@test/unit/helpers/test.unit.request.helper';

describe('TermPolicyGetListUserPendingUseCase', () => {
    const termPolicyAcceptanceService: MockProxy<TermPolicyAcceptanceService> =
        mock<TermPolicyAcceptanceService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();
    const userContext = buildUserContext(
        buildUser('user-1', 'user@example.com')
    );
    const authContext = buildAuthJwtAccessContext(userContext.user.id);
    const page: IResponsePaginationReturn<ITermPolicyRef> = {
        type: EnumPaginationType.cursor,
        perPage: 20,
        hasNext: true,
        cursor: 'next-cursor',
        data: [
            {
                id: 'term-policy-1',
                type: EnumTermPolicyType.privacy,
                version: 1,
            },
        ],
    };
    let useCase: TermPolicyGetListUserPendingUseCase;

    beforeEach(async () => {
        termPolicyAcceptanceService.getListUserPending.mockResolvedValue(page);
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                TermPolicyGetListUserPendingUseCase,
                {
                    provide: TermPolicyAcceptanceService,
                    useValue: termPolicyAcceptanceService,
                },
                ...TestUnitKitProviders,
                {
                    provide: ConfigService,
                    useValue: buildConfigService(TestUnitKitConfigValues),
                },
                { provide: RequestStoreService, useValue: requestStoreService },
            ],
        }).compile();

        useCase = module.get(TermPolicyGetListUserPendingUseCase);
    });

    describe('execute', () => {
        const query: TermPolicyPendingListRequestDto = {};

        it('asks for the default required types of the caller with the latest preset under the list scope', async () => {
            await useCase.execute(authContext, query);

            expect(
                termPolicyAcceptanceService.getListUserPending
            ).toHaveBeenCalledWith(
                'user-1',
                [EnumTermPolicyType.termsOfService, EnumTermPolicyType.privacy],
                {
                    limit: 20,
                    orderBy: [{ createdAt: 'desc' }],
                    fingerprint: '6b20359b4f9f5d27',
                }
            );
        });

        it('merges the pagination store patch and returns the page with its metadata', async () => {
            const result = await useCase.execute(authContext, query);

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                {
                    perPage: 20,
                    orderBy: 'latest',
                    availableSearch: [],
                    availableOrderBy: [
                        'latest',
                        'recentlyPublished',
                        'latestVersion',
                    ],
                }
            );
            expect(result).toEqual(page);
        });
    });
});
