import type { IStorageSignedDownload } from '@common/storage/interfaces/storage.interface';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import { TermPolicyContentService } from '@modules/term-policy/services/term-policy.content.service';
import { Injectable } from '@nestjs/common';
import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';

@Injectable()
export class TermPolicyGetContentByAdminUseCase implements IAppUseCase<
    [string, EnumMessageLanguage],
    IResponseReturn<IStorageSignedDownload>
> {
    constructor(
        private readonly termPolicyContentService: TermPolicyContentService
    ) {}

    async execute(
        termPolicyId: string,
        language: EnumMessageLanguage
    ): Promise<IResponseReturn<IStorageSignedDownload>> {
        const presign = await this.termPolicyContentService.getContentByAdmin(
            termPolicyId,
            language
        );

        return { data: presign };
    }
}
