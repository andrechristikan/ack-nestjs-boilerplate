import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { TermPolicyDefaultRequiredTypes } from '@modules/term-policy/constants/term-policy.constant';
import {
    TermPolicyOrderBy,
    TermPolicyPendingSharedListCursorScope,
} from '@modules/term-policy/constants/term-policy.list.constant';
import type { TermPolicyPendingListRequestDto } from '@modules/term-policy/dtos/request/term-policy.pending-list.request.dto';
import { EnumTermPolicyOrderBy } from '@modules/term-policy/enums/term-policy.enum';
import type { ITermPolicyRef } from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyAcceptanceService } from '@modules/term-policy/services/term-policy.acceptance.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class TermPolicyGetListUserPendingUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, TermPolicyPendingListRequestDto],
    IResponsePaginationReturn<ITermPolicyRef>
> {
    constructor(
        private readonly termPolicyAcceptanceService: TermPolicyAcceptanceService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        query: TermPolicyPendingListRequestDto
    ): Promise<IResponsePaginationReturn<ITermPolicyRef>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: TermPolicyPendingSharedListCursorScope,
            orderBy: TermPolicyOrderBy,
            defaultOrderBy: EnumTermPolicyOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        return this.termPolicyAcceptanceService.getListUserPending(
            authContext.userId,
            TermPolicyDefaultRequiredTypes,
            params
        );
    }
}
