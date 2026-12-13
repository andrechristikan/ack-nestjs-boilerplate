import { mock } from 'vitest-mock-extended';
import type { MockProxy } from 'vitest-mock-extended';
import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { OutboxService } from '@common/outbox/services/outbox.service';
import {
    EnumActivityLogAction,
    EnumWorkspaceAiProvider,
} from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { EnumWorkspaceStatusCodeError } from '@modules/workspace/enums/workspace.status-code.enum';
import type { IWorkspaceAiSettingKey } from '@modules/workspace/interfaces/workspace.interface';
import { WorkspaceAiSettingNotFoundException } from '@modules/workspace/exceptions/workspace.ai-setting-not-found.exception';
import { WorkspaceAiSettingRepository } from '@modules/workspace/repositories/workspace.ai-setting.repository';
import type { WorkspaceAiSettingService } from '@modules/workspace/services/workspace.ai-setting.service';
import { buildActivityLogCreateManyEffect } from '@test/unit/helpers/test.unit.activity-log-effect.helper';
import {
    buildApiKeyContext,
    buildAuthJwtAccessContext,
    buildRequestContext,
} from '@test/unit/helpers/test.unit.request.helper';
import {
    buildWorkspaceAiSettingRow,
    createWorkspaceAiSettingService,
    decryptWorkspaceAiApiKey,
    encryptWorkspaceAiApiKey,
} from '@test/unit/helpers/test.unit.workspace-ai-setting.helper';

describe('WorkspaceAiSettingService', () => {
    const workspaceAiSettingRepository: MockProxy<WorkspaceAiSettingRepository> =
        mock<WorkspaceAiSettingRepository>();
    const outboxService: MockProxy<OutboxService> = mock<OutboxService>();
    const activityLogQueue: MockProxy<ActivityLogQueue> =
        mock<ActivityLogQueue>();
    const workspaceId = '64b7f0f2a1b2c3d4e5f60001';
    const tx = {} as IDatabaseTransactionClient;
    const emptyRow = buildWorkspaceAiSettingRow();
    const plainApiKey = 'sk-ant-api03-abcdefghijklmnop-a3F9';
    const storedRowWithKey = buildWorkspaceAiSettingRow({
        aiEnabled: true,
        aiProvider: EnumWorkspaceAiProvider.anthropic,
        aiModel: 'claude-opus',
        aiApiKeyEncrypted: encryptWorkspaceAiApiKey(plainApiKey, workspaceId),
    });
    const requestContext = buildRequestContext();
    const apiKeyContext = buildApiKeyContext();
    const authContext = buildAuthJwtAccessContext('user-1');
    const entry = buildActivityLogCreateManyEffect('entry');

    let service: WorkspaceAiSettingService;

    beforeEach(async () => {
        activityLogQueue.recordEffect.mockReturnValue(entry);
        service = await createWorkspaceAiSettingService(
            workspaceAiSettingRepository,
            outboxService,
            activityLogQueue
        );
    });

    describe('assertComplete', () => {
        it('throws the incomplete exception when AI is on without a provider', () => {
            expect(() =>
                service.assertComplete(
                    {
                        aiEnabled: true,
                        aiProvider: null,
                        aiModel: 'claude-opus',
                    },
                    storedRowWithKey
                )
            ).toThrow(
                expect.objectContaining({
                    module: 'workspace',
                    statusCode:
                        EnumWorkspaceStatusCodeError.aiSettingIncomplete,
                })
            );
        });

        it('throws the incomplete exception when AI is on without a model', () => {
            expect(() =>
                service.assertComplete(
                    {
                        aiEnabled: true,
                        aiProvider: EnumWorkspaceAiProvider.anthropic,
                        aiModel: null,
                    },
                    storedRowWithKey
                )
            ).toThrow(
                expect.objectContaining({
                    module: 'workspace',
                    statusCode:
                        EnumWorkspaceStatusCodeError.aiSettingIncomplete,
                })
            );
        });

        it('throws the incomplete exception when AI is on with no key sent and none stored', () => {
            expect(() =>
                service.assertComplete(
                    {
                        aiEnabled: true,
                        aiProvider: EnumWorkspaceAiProvider.anthropic,
                        aiModel: 'claude-opus',
                    },
                    emptyRow
                )
            ).toThrow(
                expect.objectContaining({
                    module: 'workspace',
                    statusCode:
                        EnumWorkspaceStatusCodeError.aiSettingIncomplete,
                })
            );
        });

        it('throws the incomplete exception when AI is off and a key is sent', () => {
            expect(() =>
                service.assertComplete(
                    {
                        aiEnabled: false,
                        aiProvider: null,
                        aiModel: null,
                        aiApiKey: plainApiKey,
                    },
                    emptyRow
                )
            ).toThrow(
                expect.objectContaining({
                    module: 'workspace',
                    statusCode:
                        EnumWorkspaceStatusCodeError.aiSettingIncomplete,
                })
            );
        });

        it('passes when AI is on with a provider, a model, and a key in the body', () => {
            expect(() =>
                service.assertComplete(
                    {
                        aiEnabled: true,
                        aiProvider: EnumWorkspaceAiProvider.anthropic,
                        aiModel: 'claude-opus',
                        aiApiKey: plainApiKey,
                    },
                    emptyRow
                )
            ).not.toThrow();
        });

        it('passes when AI is on with a stored key and no key in the body', () => {
            expect(() =>
                service.assertComplete(
                    {
                        aiEnabled: true,
                        aiProvider: EnumWorkspaceAiProvider.openai,
                        aiModel: 'gpt-5',
                    },
                    storedRowWithKey
                )
            ).not.toThrow();
        });

        it('passes when AI is off without a key', () => {
            expect(() =>
                service.assertComplete(
                    { aiEnabled: false, aiProvider: null, aiModel: null },
                    storedRowWithKey
                )
            ).not.toThrow();
        });
    });

    describe('getByWorkspace', () => {
        it('throws the not-found exception when the workspace has no AI setting row', async () => {
            workspaceAiSettingRepository.findOneByWorkspace.mockResolvedValue(
                null
            );

            const result = service.getByWorkspace(workspaceId);

            await expect(result).rejects.toBeInstanceOf(
                WorkspaceAiSettingNotFoundException
            );
            await expect(result).rejects.toMatchObject({
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.aiSettingNotFound,
            });
            expect(
                workspaceAiSettingRepository.findOneByWorkspace
            ).toHaveBeenCalledWith(workspaceId);
        });

        it('returns the row the repository finds', async () => {
            const row = buildWorkspaceAiSettingRow({
                aiEnabled: true,
                aiProvider: EnumWorkspaceAiProvider.anthropic,
                aiModel: 'claude-opus',
                aiApiKeyEncrypted: 'ciphertext',
            });
            workspaceAiSettingRepository.findOneByWorkspace.mockResolvedValue(
                row
            );

            const result = await service.getByWorkspace(workspaceId);

            expect(result).toBe(row);
        });
    });

    describe('getMaskedByWorkspace', () => {
        it('answers the decrypted key censored and no ciphertext field', async () => {
            workspaceAiSettingRepository.findOneByWorkspace.mockResolvedValue(
                storedRowWithKey
            );

            const result = await service.getMaskedByWorkspace(workspaceId);

            expect(result).toEqual({
                aiEnabled: true,
                aiProvider: EnumWorkspaceAiProvider.anthropic,
                aiModel: 'claude-opus',
                aiApiKeyMasked: 'sk-**********a3F9',
            });
            expect(result).not.toHaveProperty('aiApiKeyEncrypted');
            expect(
                workspaceAiSettingRepository.findOneByWorkspace
            ).toHaveBeenCalledWith(workspaceId);
        });

        it('answers a null mask when no key is stored', async () => {
            workspaceAiSettingRepository.findOneByWorkspace.mockResolvedValue(
                emptyRow
            );

            const result = await service.getMaskedByWorkspace(workspaceId);

            expect(result).toEqual({
                aiEnabled: false,
                aiProvider: null,
                aiModel: null,
                aiApiKeyMasked: null,
            });
        });

        it('throws the not-found exception when the workspace has no AI setting row', async () => {
            workspaceAiSettingRepository.findOneByWorkspace.mockResolvedValue(
                null
            );

            await expect(
                service.getMaskedByWorkspace(workspaceId)
            ).rejects.toMatchObject({
                module: 'workspace',
                statusCode: EnumWorkspaceStatusCodeError.aiSettingNotFound,
            });
        });
    });

    describe('updateInTx', () => {
        it('writes a ciphertext of the sent key bound to the workspace id and the readable fields as given', async () => {
            const written: IWorkspaceAiSettingKey[] = [];
            workspaceAiSettingRepository.updateInTx.mockImplementation(
                async (_tx, _id, _data, key) => {
                    if (key !== null) {
                        written.push(key);
                    }
                }
            );

            await service.updateInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                workspaceId,
                emptyRow,
                {
                    aiEnabled: true,
                    aiProvider: EnumWorkspaceAiProvider.anthropic,
                    aiModel: 'claude-opus',
                    aiApiKey: plainApiKey,
                }
            );

            expect(
                workspaceAiSettingRepository.updateInTx
            ).toHaveBeenCalledTimes(1);
            expect(
                workspaceAiSettingRepository.updateInTx
            ).toHaveBeenCalledWith(
                tx,
                emptyRow.id,
                {
                    aiEnabled: true,
                    aiProvider: EnumWorkspaceAiProvider.anthropic,
                    aiModel: 'claude-opus',
                },
                { aiApiKeyEncrypted: expect.any(String) }
            );
            const encrypted = written[0]!.aiApiKeyEncrypted!;
            expect(encrypted).not.toContain(plainApiKey);
            expect(decryptWorkspaceAiApiKey(encrypted, workspaceId)).toBe(
                plainApiKey
            );
        });

        it('passes null as the key when AI is on and no key is sent', async () => {
            await service.updateInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                workspaceId,
                storedRowWithKey,
                {
                    aiEnabled: true,
                    aiProvider: EnumWorkspaceAiProvider.openai,
                    aiModel: 'gpt-5',
                }
            );

            expect(
                workspaceAiSettingRepository.updateInTx
            ).toHaveBeenCalledWith(
                tx,
                storedRowWithKey.id,
                {
                    aiEnabled: true,
                    aiProvider: EnumWorkspaceAiProvider.openai,
                    aiModel: 'gpt-5',
                },
                null
            );
        });

        it('passes the ciphertext column as null when AI is off', async () => {
            await service.updateInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                workspaceId,
                storedRowWithKey,
                { aiEnabled: false, aiProvider: null, aiModel: null }
            );

            expect(
                workspaceAiSettingRepository.updateInTx
            ).toHaveBeenCalledWith(
                tx,
                storedRowWithKey.id,
                { aiEnabled: false, aiProvider: null, aiModel: null },
                { aiApiKeyEncrypted: null }
            );
        });

        it('adds one entry with no metadata on the same tx after the write', async () => {
            const order: string[] = [];
            workspaceAiSettingRepository.updateInTx.mockImplementation(
                async () => {
                    order.push('updateInTx');
                }
            );
            outboxService.addInTx.mockImplementation(async () => {
                order.push('addInTx');

                return 'outbox-id';
            });

            await service.updateInTx(
                tx,
                requestContext,
                apiKeyContext,
                authContext,
                workspaceId,
                storedRowWithKey,
                { aiEnabled: false, aiProvider: null, aiModel: null }
            );

            expect(activityLogQueue.recordEffect).toHaveBeenCalledTimes(1);
            expect(activityLogQueue.recordEffect).toHaveBeenCalledWith(
                requestContext,
                apiKeyContext,
                authContext,
                null,
                {
                    action: EnumActivityLogAction.workspaceAiSettingUpdated,
                    userId: 'user-1',
                    createdBy: 'user-1',
                    workspaceId,
                }
            );
            expect(outboxService.addInTx).toHaveBeenCalledTimes(1);
            expect(outboxService.addInTx).toHaveBeenCalledWith(tx, entry);
            expect(order).toEqual(['updateInTx', 'addInTx']);
        });
    });

    describe('createManyInTx', () => {
        it('passes the transaction and the owners to the repository', async () => {
            const owners = [
                { workspaceId, userId: 'user-1' },
                { workspaceId: '64b7f0f2a1b2c3d4e5f60002', userId: 'user-2' },
            ];

            await service.createManyInTx(tx, owners);

            expect(
                workspaceAiSettingRepository.createManyInTx
            ).toHaveBeenCalledWith(tx, owners);
        });
    });

    describe('deleteManyByWorkspacesInTx', () => {
        it('passes the transaction and the workspace ids to the repository', async () => {
            const workspaceIds = [workspaceId, '64b7f0f2a1b2c3d4e5f60002'];

            await service.deleteManyByWorkspacesInTx(tx, workspaceIds);

            expect(
                workspaceAiSettingRepository.deleteManyByWorkspacesInTx
            ).toHaveBeenCalledWith(tx, workspaceIds);
        });
    });
});
