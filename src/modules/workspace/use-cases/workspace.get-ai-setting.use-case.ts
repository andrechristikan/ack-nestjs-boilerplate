import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import type {
    IWorkspaceAiSettingMasked,
    IWorkspaceContext,
} from '@modules/workspace/interfaces/workspace.interface';
import { WorkspaceAiSettingService } from '@modules/workspace/services/workspace.ai-setting.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class WorkspaceGetAiSettingUseCase implements IAppUseCase<
    [IWorkspaceContext],
    IResponseReturn<IWorkspaceAiSettingMasked>
> {
    constructor(
        private readonly workspaceAiSettingService: WorkspaceAiSettingService
    ) {}

    async execute(
        workspaceContext: IWorkspaceContext
    ): Promise<IResponseReturn<IWorkspaceAiSettingMasked>> {
        const data = await this.workspaceAiSettingService.getMaskedByWorkspace(
            workspaceContext.workspaceId
        );

        return { data };
    }
}
