import { ObjectStorageService } from '@common/storage/services/storage.object.service';
import { DatabaseService } from '@common/database/services/database.service';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { TermPolicyResponseSchema } from '@modules/term-policy/dtos/response/term-policy.response.dto';
import type { TermPolicyResponseDto } from '@modules/term-policy/dtos/response/term-policy.response.dto';
import { TermPolicyContentService } from '@modules/term-policy/services/term-policy.content.service';
import { TermPolicyService } from '@modules/term-policy/services/term-policy.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';

@Injectable()
export class TermPolicyDeleteByAdminUseCase implements IAppUseCase<
    [IRequestContext, IApiKeyContext, IAuthJwtAccessContext, string],
    IResponseReturn<TermPolicyResponseDto>
> {
    constructor(
        private readonly objectStorageService: ObjectStorageService,
        private readonly termPolicyService: TermPolicyService,
        private readonly termPolicyContentService: TermPolicyContentService,
        private readonly databaseService: DatabaseService
    ) {}

    async execute(
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        termPolicyId: string
    ): Promise<IResponseReturn<TermPolicyResponseDto>> {
        const termPolicy =
            await this.termPolicyContentService.getDraftById(termPolicyId);
        const deleted = await this.databaseService.withTransaction(async tx =>
            this.termPolicyService.deleteByAdminInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                termPolicy
            )
        );

        return {
            data: TermPolicyResponseSchema.parse({
                ...deleted,
                contents: deleted.contents.map(content => {
                    const asset =
                        this.objectStorageService.toAssetResponse(content);
                    return { ...asset, language: content.language };
                }),
            }),
        };
    }
}
