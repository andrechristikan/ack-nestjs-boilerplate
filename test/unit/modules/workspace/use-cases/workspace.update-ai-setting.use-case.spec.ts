import { Test } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import {
    EnumWorkspaceAiProvider,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import type { WorkspaceAiSettingUpdateRequestDto } from '@modules/workspace/dtos/request/workspace.ai-setting-update.request.dto';
import { WorkspaceAiSettingIncompleteException } from '@modules/workspace/exceptions/workspace.ai-setting-incomplete.exception';
import { WorkspaceAiSettingNotFoundException } from '@modules/workspace/exceptions/workspace.ai-setting-not-found.exception';
import { WorkspaceAiSettingService } from '@modules/workspace/services/workspace.ai-setting.service';
import { WorkspaceUpdateAiSettingUseCase } from '@modules/workspace/use-cases/workspace.update-ai-setting.use-case';
import {
    buildApiKeyContext,
    buildAuthJwtAccessContext,
    buildRequestContext,
    buildWorkspace,
    buildWorkspaceContext,
    buildWorkspaceMember,
} from '@test/unit/helpers/test.unit.request.helper';
import { buildWorkspaceAiSettingRow } from '@test/unit/helpers/test.unit.workspace-ai-setting.helper';

describe('WorkspaceUpdateAiSettingUseCase', () => {
    const workspaceAiSettingService: MockProxy<WorkspaceAiSettingService> =
        mock<WorkspaceAiSettingService>();
    const databaseService: MockProxy<DatabaseService> = mock<DatabaseService>();
    const tx = {} as IDatabaseTransactionClient;
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const authContext = buildAuthJwtAccessContext('user-1');
    const workspaceContext = buildWorkspaceContext(
        buildWorkspace(),
        buildWorkspaceMember('user-1', EnumWorkspaceMemberRole.admin)
    );
    const setting = buildWorkspaceAiSettingRow();
    const body: WorkspaceAiSettingUpdateRequestDto = {
        aiEnabled: true,
        aiProvider: EnumWorkspaceAiProvider.anthropic,
        aiModel: 'claude-opus',
        aiApiKey: 'sk-ant-api03-abcdefghijklmnop-a3F9',
    };

    let useCase: WorkspaceUpdateAiSettingUseCase;

    beforeEach(async () => {
        databaseService.withTransaction.mockImplementation(fn => fn(tx));
        workspaceAiSettingService.getByWorkspace.mockResolvedValue(setting);

        const module = await Test.createTestingModule({
            providers: [
                WorkspaceUpdateAiSettingUseCase,
                {
                    provide: WorkspaceAiSettingService,
                    useValue: workspaceAiSettingService,
                },
                { provide: DatabaseService, useValue: databaseService },
            ],
        }).compile();

        useCase = module.get(WorkspaceUpdateAiSettingUseCase);
    });

    describe('execute', () => {
        it('loads the row, asserts it complete, then writes on the transaction', async () => {
            const order: string[] = [];
            workspaceAiSettingService.getByWorkspace.mockImplementation(
                async () => {
                    order.push('getByWorkspace');

                    return setting;
                }
            );
            workspaceAiSettingService.assertComplete.mockImplementation(() => {
                order.push('assertComplete');
            });
            databaseService.withTransaction.mockImplementation(async fn => {
                order.push('withTransaction');

                return fn(tx);
            });

            const result = await useCase.execute(
                requestContext,
                apiKeyContext,
                authContext,
                workspaceContext,
                body
            );

            expect(order).toEqual([
                'getByWorkspace',
                'assertComplete',
                'withTransaction',
            ]);
            expect(
                workspaceAiSettingService.getByWorkspace
            ).toHaveBeenCalledWith(workspaceContext.workspaceId);
            expect(
                workspaceAiSettingService.assertComplete
            ).toHaveBeenCalledWith(body, setting);
            expect(workspaceAiSettingService.updateInTx).toHaveBeenCalledWith(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                workspaceContext.workspaceId,
                setting,
                body
            );
            expect(result).toEqual({});
        });

        it('rejects with the not-found exception and opens no transaction', async () => {
            const failure = new WorkspaceAiSettingNotFoundException();
            workspaceAiSettingService.getByWorkspace.mockRejectedValue(failure);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    workspaceContext,
                    body
                )
            ).rejects.toBe(failure);

            expect(
                workspaceAiSettingService.assertComplete
            ).not.toHaveBeenCalled();
            expect(databaseService.withTransaction).not.toHaveBeenCalled();
        });

        it('rejects with the incomplete exception and opens no transaction', async () => {
            const failure = new WorkspaceAiSettingIncompleteException();
            workspaceAiSettingService.assertComplete.mockImplementation(() => {
                throw failure;
            });

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    workspaceContext,
                    body
                )
            ).rejects.toBe(failure);

            expect(databaseService.withTransaction).not.toHaveBeenCalled();
            expect(workspaceAiSettingService.updateInTx).not.toHaveBeenCalled();
        });

        it('rejects with the write failure', async () => {
            const failure = new Error('write failed');
            workspaceAiSettingService.updateInTx.mockRejectedValue(failure);

            await expect(
                useCase.execute(
                    requestContext,
                    apiKeyContext,
                    authContext,
                    workspaceContext,
                    body
                )
            ).rejects.toBe(failure);
        });
    });
});
