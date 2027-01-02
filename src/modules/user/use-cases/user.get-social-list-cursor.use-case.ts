import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import {
    UserSocialCursorOrderBy,
    UserSocialSharedListCursorScope,
} from '@modules/user/constants/user.list.constant';
import type { UserSocialListRequestDto } from '@modules/user/dtos/request/user.social-list.request.dto';
import { EnumUserSocialCursorOrderBy } from '@modules/user/enums/user.enum';
import type { IUserSocialList } from '@modules/user/interfaces/user.interface';
import { UserSocialService } from '@modules/user/services/user.social.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserGetSocialListCursorUseCase implements IAppUseCase<
    [IAuthJwtAccessContext, UserSocialListRequestDto],
    IResponsePaginationReturn<IUserSocialList>
> {
    constructor(
        private readonly userSocialService: UserSocialService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        query: UserSocialListRequestDto
    ): Promise<IResponsePaginationReturn<IUserSocialList>> {
        const { params, storePatch } = this.paginationQueryUtil.cursor(query, {
            scope: UserSocialSharedListCursorScope,
            orderBy: UserSocialCursorOrderBy,
            defaultOrderBy: EnumUserSocialCursorOrderBy.latest,
        });
        this.requestStoreService.merge(PaginationStoreKey, storePatch);

        return this.userSocialService.getListCursor(authContext.userId, params);
    }
}
