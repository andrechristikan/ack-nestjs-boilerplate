import type { IAppUseCase } from '@app/interfaces/app.use-case.interface';
import { DatabaseService } from '@common/database/services/database.service';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import type { IResponseReturn } from '@common/response/interfaces/response.interface';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import type { WorkspaceAiSettingUpdateRequestDto } from '@modules/workspace/dtos/request/workspace.ai-setting-update.request.dto';
import type { IWorkspaceContext } from '@modules/workspace/interfaces/workspace.interface';
import { WorkspaceAiSettingService } from '@modules/workspace/services/workspace.ai-setting.service';
import { Injectable } from '@nestjs/common';

@Injectable()
export class WorkspaceUpdateAiSettingUseCase implements IAppUseCase<
    [
        IRequestContext,
        IApiKeyContext,
        IAuthJwtAccessContext,
        IWorkspaceContext,
        WorkspaceAiSettingUpdateRequestDto,
    ],
    IResponseReturn<void>
> {
    constructor(
        private readonly workspaceAiSettingService: WorkspaceAiSettingService,
        private readonly databaseService: DatabaseService
    ) {}

    async execute(
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        workspaceContext: IWorkspaceContext,
        body: WorkspaceAiSettingUpdateRequestDto
    ): Promise<IResponseReturn<void>> {
        const setting = await this.workspaceAiSettingService.getByWorkspace(
            workspaceContext.workspaceId
        );
        this.workspaceAiSettingService.assertComplete(body, setting);

        await this.databaseService.withTransaction(async tx =>
            this.workspaceAiSettingService.updateInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                workspaceContext.workspaceId,
                setting,
                body
            )
        );

        return {};
    }
}
