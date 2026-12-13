import { Test } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import { EnumWorkspaceAiProvider } from '@generated/prisma-client/client';
import { WorkspaceAiSettingNotFoundException } from '@modules/workspace/exceptions/workspace.ai-setting-not-found.exception';
import { WorkspaceAiSettingService } from '@modules/workspace/services/workspace.ai-setting.service';
import { WorkspaceGetAiSettingUseCase } from '@modules/workspace/use-cases/workspace.get-ai-setting.use-case';
import {
    buildWorkspace,
    buildWorkspaceContext,
    buildWorkspaceMember,
} from '@test/unit/helpers/test.unit.request.helper';

describe('WorkspaceGetAiSettingUseCase', () => {
    const workspaceAiSettingService: MockProxy<WorkspaceAiSettingService> =
        mock<WorkspaceAiSettingService>();
    const workspaceContext = buildWorkspaceContext(
        buildWorkspace(),
        buildWorkspaceMember('user-1')
    );

    let useCase: WorkspaceGetAiSettingUseCase;

    beforeEach(async () => {
        const module = await Test.createTestingModule({
            providers: [
                WorkspaceGetAiSettingUseCase,
                {
                    provide: WorkspaceAiSettingService,
                    useValue: workspaceAiSettingService,
                },
            ],
        }).compile();

        useCase = module.get(WorkspaceGetAiSettingUseCase);
    });

    describe('execute', () => {
        it('returns the AI setting of the context workspace as data', async () => {
            const masked = {
                aiEnabled: true,
                aiProvider: EnumWorkspaceAiProvider.openai,
                aiModel: 'gpt-5',
                aiApiKeyMasked: 'sk-**********a3F9',
            };
            workspaceAiSettingService.getMaskedByWorkspace.mockResolvedValue(
                masked
            );

            const result = await useCase.execute(workspaceContext);

            expect(
                workspaceAiSettingService.getMaskedByWorkspace
            ).toHaveBeenCalledWith(workspaceContext.workspaceId);
            expect(result).toEqual({ data: masked });
        });

        it('propagates the not-found exception', async () => {
            workspaceAiSettingService.getMaskedByWorkspace.mockRejectedValue(
                new WorkspaceAiSettingNotFoundException()
            );

            const result = useCase.execute(workspaceContext);

            await expect(result).rejects.toBeInstanceOf(
                WorkspaceAiSettingNotFoundException
            );
        });
    });
});
