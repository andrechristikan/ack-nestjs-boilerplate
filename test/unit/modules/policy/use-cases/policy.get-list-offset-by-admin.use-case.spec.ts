import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { EnumPaginationType } from '@common/pagination/enums/pagination.enum';
import type { IPaginationOffsetReturn } from '@common/pagination/interfaces/pagination.interface';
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
import { PolicyGetListOffsetByAdminUseCase } from '@modules/policy/use-cases/policy.get-list-offset-by-admin.use-case';

describe('PolicyGetListOffsetByAdminUseCase', () => {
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
    const page: IPaginationOffsetReturn<Policy> = {
        type: EnumPaginationType.offset,
        count: 1,
        perPage: 20,
        page: 1,
        totalPage: 1,
        hasNext: false,
        hasPrevious: false,
        data: [policy],
    };

    let useCase: PolicyGetListOffsetByAdminUseCase;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                PolicyGetListOffsetByAdminUseCase,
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

        useCase = module.get(PolicyGetListOffsetByAdminUseCase);
    });

    describe('execute', () => {
        it('returns the first page of the role sorted by subject with its metadata', async () => {
            policyService.getListOffsetByAdmin.mockResolvedValue(page);

            const result = await useCase.execute('role-1', {});

            expect(result).toEqual(page);
            expect(policyService.getListOffsetByAdmin).toHaveBeenCalledWith(
                'role-1',
                { skip: 0, limit: 20, orderBy: [{ subject: 'asc' }] }
            );
        });

        it('merges the pagination patch under the pagination store key', async () => {
            policyService.getListOffsetByAdmin.mockResolvedValue(page);

            await useCase.execute('role-1', {});

            expect(requestStoreService.merge).toHaveBeenCalledWith(
                PaginationStoreKey,
                {
                    availableSearch: [],
                    availableOrderBy: ['subject'],
                    orderBy: 'subject',
                    perPage: 20,
                    page: 1,
                }
            );
        });

        it('rejects with RoleNotFoundException for an unknown role', async () => {
            const failure = new RoleNotFoundException();
            policyService.getListOffsetByAdmin.mockResolvedValue(page);
            roleService.getById.mockRejectedValue(failure);

            await expect(useCase.execute('role-1', {})).rejects.toBe(failure);
            expect(roleService.getById).toHaveBeenCalledWith('role-1');
        });
    });
});
