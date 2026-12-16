import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { Prisma } from '@generated/prisma-client/client';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationFilterUtil } from '@common/pagination/utils/pagination.filter.util';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { SessionAdminListRequestDto } from '@modules/session/dtos/request/session.admin-list.request.dto';
import type { SessionResponseDto } from '@modules/session/dtos/response/session.response.dto';
import { SessionService } from '@modules/session/services/session.service';
import { Injectable } from '@nestjs/common';
import { SessionOrderBy } from '@modules/session/constants/session.list.constant';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { EnumSessionOrderBy } from '@modules/session/enums/session.enum';

@Injectable()
export class SessionGetListOffsetByAdminUseCase implements IAppUseCase<
    [string, SessionAdminListRequestDto],
    IResponsePaginationReturn<SessionResponseDto>
> {
    constructor(
        private readonly sessionService: SessionService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly paginationFilterUtil: PaginationFilterUtil,
        private readonly objectStorageService: ObjectStorageService,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        userId: string,
        query: SessionAdminListRequestDto
    ): Promise<IResponsePaginationReturn<SessionResponseDto>> {
        const { params, storePatch } = this.paginationQueryUtil.offset(query, {
            orderBy: SessionOrderBy,
            defaultOrderBy: EnumSessionOrderBy.latest,
        });
        const isRevoked = this.paginationFilterUtil.equalBoolean(
            Prisma.SessionScalarFieldEnum.isRevoked,
            query.isRevoked
        );
        this.requestStoreService.merge(PaginationStoreKey, {
            ...storePatch,
            filters: {
                ...storePatch.filters,
                ...(isRevoked?.storeFilter ?? {}),
            },
        });

        const { data, ...others } =
            await this.sessionService.getListOffsetByAdmin(
                userId,
                params,
                isRevoked?.where
            );
        const sessions: SessionResponseDto[] = data.map(session => {
            const photo = this.objectStorageService.toAssetResponse(
                session.user.photo
            );
            const revokedByPhoto = this.objectStorageService.toAssetResponse(
                session.revokedBy?.photo ?? null
            );
            return {
                ...session,
                user: { ...session.user, photo },
                revokedBy: session.revokedBy
                    ? { ...session.revokedBy, photo: revokedByPhoto }
                    : null,
            };
        });
        return {
            data: sessions,
            ...others,
        };
    }
}
