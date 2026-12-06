import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { PaginationStoreKey } from '@common/pagination/constants/pagination.constant';
import { PaginationQueryUtil } from '@common/pagination/utils/pagination.query.util';
import { RequestStoreService } from '@common/request/services/request.store.service';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import type { TermPolicyAcceptedListRequestDto } from '@modules/term-policy/dtos/request/term-policy.accepted-list.request.dto';
import { TermPolicyUserAcceptanceResponseSchema } from '@modules/term-policy/dtos/response/term-policy.user-acceptance.response.dto';
import type { TermPolicyUserAcceptanceResponseDto } from '@modules/term-policy/dtos/response/term-policy.user-acceptance.response.dto';
import { TermPolicyAcceptanceService } from '@modules/term-policy/services/term-policy.acceptance.service';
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
    IResponsePaginationReturn<TermPolicyUserAcceptanceResponseDto>
> {
    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly termPolicyAcceptanceService: TermPolicyAcceptanceService,
        private readonly paginationQueryUtil: PaginationQueryUtil,
        private readonly requestStoreService: RequestStoreService
    ) {}

    async execute(
        authContext: IAuthJwtAccessContext,
        query: TermPolicyAcceptedListRequestDto
    ): Promise<IResponsePaginationReturn<TermPolicyUserAcceptanceResponseDto>> {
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
        return {
            data: data.map(row => {
                const photo = this.objectStorageService.toAssetResponse(
                    row.user.photo
                );
                return TermPolicyUserAcceptanceResponseSchema.parse({
                    ...row,
                    user: {
                        ...row.user,
                        photo,
                    },
                    termPolicy: {
                        ...row.termPolicy,
                        contents: row.termPolicy.contents.map(content => {
                            const asset =
                                this.objectStorageService.toAssetResponse(
                                    content
                                );
                            return { ...asset, language: content.language };
                        }),
                    },
                });
            }),
            ...others,
        };
    }
}
