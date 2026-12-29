import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import type { IPaginationCursorReturn } from '@common/pagination/interfaces/pagination.interface';
import { RequestStoreService } from '@common/request/services/request.store.service';
import { ConfigService } from '@nestjs/config';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';
import {
    EnumPolicyAction,
    EnumPolicySubject,
} from '@generated/prisma-client/client';
import type { Policy } from '@generated/prisma-client/client';
import { RoleService } from '@modules/role/services/role.service';
import { RoleNotFoundException } from '@modules/role/exceptions/role.not-found.exception';
import { PolicyService } from '@modules/policy/services/policy.service';
import { PolicyGetListCursorBySystemUseCase } from '@modules/policy/use-cases/policy.get-list-cursor-by-system.use-case';

describe('PolicyGetListCursorBySystemUseCase', () => {
    const policyService: MockProxy<PolicyService> = mock<PolicyService>();
    const roleService: MockProxy<RoleService> = mock<RoleService>();
    const requestStoreService: MockProxy<RequestStoreService> =
        mock<RequestStoreService>();

    const now = new Date('2026-01-01T00:00:00.000Z');
    const policy: Policy = {
        id: 'policy-1',
        createdAt: now,
        createdBy: null,
        updatedAt: now,
        updatedBy: null,
        roleId: 'role-1',
        subject: EnumPolicySubject.user,
        action: [EnumPolicyAction.manage],
    };
    const page: IPaginationCursorReturn<Policy> = {
        type: EnumPaginationType.cursor,
        perPage: 20,
        hasNext: false,
        data: [policy],
    };

    let useCase: PolicyGetListCursorBySystemUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PolicyGetListCursorBySystemUseCase,
                { provide: PolicyService, useValue: policyService },
                { provide: RoleService, useValue: roleService },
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

        useCase = module.get(PolicyGetListCursorBySystemUseCase);
    });

    describe('execute', () => {
        it('returns the first page of the role newest first, scoped to this list, with its metadata', async () => {
            policyService.getListCursorBySystem.mockResolvedValue(page);

            const result = await useCase.execute('role-1', {});

            expect(result).toEqual(page);
            expect(policyService.getListCursorBySystem).toHaveBeenCalledWith(
                'role-1',
                {
                    limit: 20,
                    orderBy: [{ createdAt: 'desc' }],
                    fingerprint: '76b5bac2c6dcf7d8',
                }
            );
        });

        it('merges the pagination patch under the pagination store key', async () => {
            policyService.getListCursorBySystem.mockResolvedValue(page);

            await useCase.execute('role-1', {});

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                {
                    availableSearch: [],
                    availableOrderBy: ['latest'],
                    orderBy: 'latest',
                    perPage: 20,
                }
            );
        });

        it('rejects with RoleNotFoundException for an unknown role', async () => {
            const failure = new RoleNotFoundException();
            policyService.getListCursorBySystem.mockResolvedValue(page);
            roleService.getById.mockRejectedValue(failure);

            await expect(useCase.execute('role-1', {})).rejects.toBe(failure);
            expect(roleService.getById).toHaveBeenCalledWith('role-1');
        });
    });
});
