import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { DatabaseService } from '@common/database/services/database.service';
import { WorkspaceAiSettingSelect } from '@modules/workspace/constants/workspace.constant';
import type { IWorkspaceAiSettingRepository } from '@modules/workspace/interfaces/workspace.ai-setting-repository.interface';
import type {
    IWorkspaceAiSetting,
    IWorkspaceAiSettingKey,
    IWorkspaceAiSettingUpdate,
    IWorkspaceSettingOwner,
} from '@modules/workspace/interfaces/workspace.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class WorkspaceAiSettingRepository implements IWorkspaceAiSettingRepository {
    constructor(private readonly databaseService: DatabaseService) {}

    async findOneByWorkspace(
        workspaceId: string
    ): Promise<IWorkspaceAiSetting | null> {
        return this.databaseService.client.workspaceAiSetting.findUnique({
            where: { workspaceId },
            select: WorkspaceAiSettingSelect,
        });
    }

    async createManyInTx(
        tx: IDatabaseTransactionClient,
        owners: IWorkspaceSettingOwner[]
    ): Promise<void> {
        await tx.workspaceAiSetting.createMany({
            data: owners.map(({ workspaceId, userId }) => ({
                workspaceId,
                aiEnabled: false,
                aiProvider: null,
                aiModel: null,
                aiApiKeyEncrypted: null,
                createdBy: userId,
            })),
        });
    }

    async updateInTx(
        tx: IDatabaseTransactionClient,
        id: string,
        data: IWorkspaceAiSettingUpdate,
        key: IWorkspaceAiSettingKey | null
    ): Promise<void> {
        await tx.workspaceAiSetting.update({
            where: { id },
            data: { ...data, ...(key !== null && key) },
        });
    }

    async deleteManyByWorkspacesInTx(
        tx: IDatabaseTransactionClient,
        workspaceIds: string[]
    ): Promise<void> {
        await tx.workspaceAiSetting.deleteMany({
            where: { workspaceId: { in: workspaceIds } },
        });
    }
}
