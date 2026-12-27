import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { PasswordHistorySharedListRequestDto } from '@modules/password-history/dtos/request/password-history.shared-list.request.dto';
import type { IPasswordHistoryView } from '@modules/password-history/interfaces/password-history.interface';
import { PasswordHistoryService } from '@modules/password-history/services/password-history.service';
import { Injectable } from '@nestjs/common';
import {
    PasswordHistoryCursorOrderBy,
    PasswordHistorySharedListCursorScope,
} from '@modules/password-history/constants/password-history.list.constant';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { EnumPasswordHistoryCursorOrderBy } from '@modules/password-history/enums/password-history.enum';

@Injectable()
export class PasswordHistoryGetListCursorUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, PasswordHistorySharedListRequestDto],
    IResponsePaginationReturn<IPasswordHistoryView>
> {
    constructor(
        private readonly passwordHistoryService: PasswordHistoryService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        query: PasswordHistorySharedListRequestDto
    ): Promise<IResponsePaginationReturn<IPasswordHistoryView>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: PasswordHistorySharedListCursorScope,
            orderBy: PasswordHistoryCursorOrderBy,
            defaultOrderBy: EnumPasswordHistoryCursorOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        const { data, ...others } =
            await this.passwordHistoryService.getListCursor(
                authContext.userId,
                params
            );

        const passwordHistories = this.passwordHistoryService.toViewList(data);

        return {
            data: passwordHistories,
            ...others,
        };
    }
}
