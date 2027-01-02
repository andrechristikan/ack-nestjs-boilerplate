import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import {
    PolicyCursorOrderBy,
    PolicySystemListCursorScope,
} from '@modules/policy/constants/policy.list.constant';
import type { PolicyDto } from '@modules/policy/dtos/policy.dto';
import type { PolicySystemListRequestDto } from '@modules/policy/dtos/request/policy.system-list.request.dto';
import { EnumPolicyCursorOrderBy } from '@modules/policy/enums/policy.enum';
import { PolicyService } from '@modules/policy/services/policy.service';
import { RoleService } from '@modules/role/services/role.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';

@Injectable()
export class PolicyGetListCursorBySystemUseCase implements IAppUseCase<
    [string, PolicySystemListRequestDto],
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
        query: PolicySystemListRequestDto
    ): Promise<IResponsePaginationReturn<PolicyDto>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: PolicySystemListCursorScope,
            orderBy: PolicyCursorOrderBy,
            defaultOrderBy: EnumPolicyCursorOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const [page] = await Promise.all([
            this.policyService.getListCursorBySystem(roleId, params),
            this.roleService.getById(roleId),
        ]);

        return page;
    }
}
