import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { PolicyOrderBy } from '@modules/policy/constants/policy.list.constant';
import type { PolicyDto } from '@modules/policy/dtos/policy.dto';
import type { PolicyAdminListRequestDto } from '@modules/policy/dtos/request/policy.admin-list.request.dto';
import { EnumPolicyOrderBy } from '@modules/policy/enums/policy.enum';
import { PolicyService } from '@modules/policy/services/policy.service';
import { RoleService } from '@modules/role/services/role.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';

@Injectable()
export class PolicyGetListOffsetByAdminUseCase implements IAppUseCase<
    [string, PolicyAdminListRequestDto],
    IResponsePaginationReturn<PolicyDto>
> {
    constructor(
        private readonly policyService: PolicyService,
        private readonly roleService: RoleService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        roleId: string,
        query: PolicyAdminListRequestDto
    ): Promise<IResponsePaginationReturn<PolicyDto>> {
        const { params, storePatch } = this.paginationQueryUtil.offset(query, {
            orderBy: PolicyOrderBy,
            defaultOrderBy: EnumPolicyOrderBy.subject,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const [page] = await Promise.all([
            this.policyService.getListOffsetByAdmin(roleId, params),
            this.roleService.getById(roleId),
        ]);

        return page;
    }
}
