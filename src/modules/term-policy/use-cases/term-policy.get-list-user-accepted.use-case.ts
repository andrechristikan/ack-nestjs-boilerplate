import { StorageObjectService } from '@common/storage/services/storage.object.service';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { TermPolicyAcceptedListRequestDto } from '@modules/term-policy/dtos/request/term-policy.accepted-list.request.dto';
import type { ITermPolicyUserAcceptanceView } from '@modules/term-policy/interfaces/term-policy.interface';
import { TermPolicyAcceptanceService } from '@modules/term-policy/services/term-policy.acceptance.service';
import { TermPolicyContentService } from '@modules/term-policy/services/term-policy.content.service';
import {
    TermPolicyAcceptanceOrderBy,
    TermPolicyAcceptanceSharedListCursorScope,
} from '@modules/term-policy/constants/term-policy.list.constant';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { EnumTermPolicyAcceptanceOrderBy } from '@modules/term-policy/enums/term-policy.enum';

@Injectable()
export class TermPolicyGetListUserAcceptedUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, TermPolicyAcceptedListRequestDto],
    IResponsePaginationReturn<ITermPolicyUserAcceptanceView>
> {
    constructor(
        private readonly storageObjectService: StorageObjectService,
        private readonly termPolicyAcceptanceService: TermPolicyAcceptanceService,
        private readonly termPolicyContentService: TermPolicyContentService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        query: TermPolicyAcceptedListRequestDto
    ): Promise<IResponsePaginationReturn<ITermPolicyUserAcceptanceView>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: TermPolicyAcceptanceSharedListCursorScope,
            orderBy: TermPolicyAcceptanceOrderBy,
            defaultOrderBy: EnumTermPolicyAcceptanceOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const { data, ...others } =
            await this.termPolicyAcceptanceService.getListUserAccepted(
                authContext.userId,
                params
            );
        const rows = data.map(row => {
            const photo = this.storageObjectService.toAssetView(row.user.photo);
            const contents = this.termPolicyContentService.toContentViews(
                row.termPolicy.contents
            );

            return {
                ...row,
                user: { ...row.user, photo },
                termPolicy: { ...row.termPolicy, contents },
            };
        });

        return { data: rows, ...others };
    }
}
