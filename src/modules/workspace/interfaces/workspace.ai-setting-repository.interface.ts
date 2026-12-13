import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import type {
    IWorkspaceAiSetting,
    IWorkspaceAiSettingKey,
    IWorkspaceAiSettingUpdate,
    IWorkspaceSettingOwner,
} from '@modules/workspace/interfaces/workspace.interface';

export interface IWorkspaceAiSettingRepository {
    findOneByWorkspace(
        workspaceId: string
    ): Promise<IWorkspaceAiSetting | null>;
    createManyInTx(
        tx: IDatabaseTransactionClient,
        owners: IWorkspaceSettingOwner[]
    ): Promise<void>;
    updateInTx(
        tx: IDatabaseTransactionClient,
        id: string,
        data: IWorkspaceAiSettingUpdate,
        key: IWorkspaceAiSettingKey | null
    ): Promise<void>;
    deleteManyByWorkspacesInTx(
        tx: IDatabaseTransactionClient,
        workspaceIds: string[]
    ): Promise<void>;
}
