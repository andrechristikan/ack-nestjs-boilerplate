import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationFilterUtil } from '@common/pagination/utils/pagination.filter.util';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { Prisma } from '@generated/prisma-client/client';
import {
    UserDefaultAvailableSearch,
    UserDefaultStatus,
    UserOrderBy,
} from '@modules/user/constants/user.list.constant';
import type { UserListRequestDto } from '@modules/user/dtos/request/user.list.request.dto';
import type { UserListResponseDto } from '@modules/user/dtos/response/user.list.response.dto';
import { EnumUserOrderBy } from '@modules/user/enums/user.enum';
import { UserService } from '@modules/user/services/user.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class UserGetListOffsetByAdminUseCase implements IAppUseCase<
    [UserListRequestDto],
    IResponsePaginationReturn<UserListResponseDto>
> {
    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly userService: UserService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly paginationFilterUtil: PaginationFilterUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        query: UserListRequestDto
    ): Promise<IResponsePaginationReturn<UserListResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.offset(query, {
            availableSearch: UserDefaultAvailableSearch,
            orderBy: UserOrderBy,
            defaultOrderBy: EnumUserOrderBy.latest,
        });
        const status = this.paginationFilterUtil.inEnum(
            Prisma.UserScalarFieldEnum.status,
            query.status,
            UserDefaultStatus
        );
        const roleId = this.paginationFilterUtil.equalString(
            Prisma.UserScalarFieldEnum.roleId,
            query.roleId
        );
        const countryId = this.paginationFilterUtil.equalString(
            Prisma.UserScalarFieldEnum.countryId,
            query.countryId
        );
        this.requestStoreService.merge(PaginationStoreKey, {
            ...storePatch,
            filters: {
                ...storePatch.filters,
                ...(status?.storeFilter ?? {}),
                ...(roleId?.storeFilter ?? {}),
                ...(countryId?.storeFilter ?? {}),
            },
        });

        const { data, ...others } = await this.userService.getListOffsetByAdmin(
            params,
            status?.where,
            roleId?.where,
            countryId?.where
        );
        const users = data.map(user => {
            const photo = this.objectStorageService.toAssetResponse(user.photo);
            return { ...user, photo };
        });
        return { data: users, ...others };
    }
}
