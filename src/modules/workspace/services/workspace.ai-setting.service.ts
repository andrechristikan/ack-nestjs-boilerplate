import type { IDatabaseTransactionClient } from '@common/database/interfaces/database.client.interface';
import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { HelperStringService } from '@common/helper/services/helper.string.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
import { EnumActivityLogAction } from '@generated/prisma-client/client';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import { WorkspaceAiSettingEncryptionPurpose } from '@modules/workspace/constants/workspace.constant';
import type { WorkspaceAiSettingUpdateRequestDto } from '@modules/workspace/dtos/request/workspace.ai-setting-update.request.dto';
import { WorkspaceAiSettingIncompleteException } from '@modules/workspace/exceptions/workspace.ai-setting-incomplete.exception';
import { WorkspaceAiSettingNotFoundException } from '@modules/workspace/exceptions/workspace.ai-setting-not-found.exception';
import type {
    IWorkspaceAiSetting,
    IWorkspaceAiSettingKey,
    IWorkspaceAiSettingMasked,
    IWorkspaceSettingOwner,
} from '@modules/workspace/interfaces/workspace.interface';
import { WorkspaceAiSettingRepository } from '@modules/workspace/repositories/workspace.ai-setting.repository';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class WorkspaceAiSettingService {
    private readonly encryptionSecret: string;

    constructor(
        private readonly workspaceAiSettingRepository: WorkspaceAiSettingRepository,
        private readonly outboxService: OutboxService,
        private readonly activityLogQueue: ActivityLogQueue,
        private readonly helperEncryptionService: HelperEncryptionService,
        private readonly helperStringService: HelperStringService,
        private readonly configService: ConfigService
    ) {
        this.encryptionSecret = this.configService.get<string>(
            'workspace.encryptionSecret'
        )!;
    }

    private toKey(
        workspaceId: string,
        body: WorkspaceAiSettingUpdateRequestDto
    ): IWorkspaceAiSettingKey | null {
        if (!body.aiEnabled) {
            return { aiApiKeyEncrypted: null };
        }

        if (body.aiApiKey === undefined) {
            return null;
        }

        const aiApiKeyEncrypted = this.helperEncryptionService.aes256Encrypt(
            body.aiApiKey,
            this.encryptionSecret,
            WorkspaceAiSettingEncryptionPurpose,
            workspaceId
        );

        return { aiApiKeyEncrypted };
    }

    async getByWorkspace(workspaceId: string): Promise<IWorkspaceAiSetting> {
        const setting =
            await this.workspaceAiSettingRepository.findOneByWorkspace(
                workspaceId
            );
        if (setting === null) {
            throw new WorkspaceAiSettingNotFoundException();
        }

        return setting;
    }

    async getMaskedByWorkspace(
        workspaceId: string
    ): Promise<IWorkspaceAiSettingMasked> {
        const { aiEnabled, aiProvider, aiModel, aiApiKeyEncrypted } =
            await this.getByWorkspace(workspaceId);
        if (aiApiKeyEncrypted === null) {
            return { aiEnabled, aiProvider, aiModel, aiApiKeyMasked: null };
        }

        const aiApiKey = this.helperEncryptionService.aes256Decrypt(
            aiApiKeyEncrypted,
            this.encryptionSecret,
            WorkspaceAiSettingEncryptionPurpose,
            workspaceId
        );
        const aiApiKeyMasked = this.helperStringService.censor(aiApiKey);

        return { aiEnabled, aiProvider, aiModel, aiApiKeyMasked };
    }

    assertComplete(
        body: WorkspaceAiSettingUpdateRequestDto,
        setting: IWorkspaceAiSetting
    ): void {
        const hasKey =
            body.aiApiKey !== undefined || setting.aiApiKeyEncrypted !== null;
        const incompleteOn =
            body.aiEnabled &&
            (body.aiProvider === null || body.aiModel === null || !hasKey);
        const keyWhileOff = !body.aiEnabled && body.aiApiKey !== undefined;
        if (incompleteOn || keyWhileOff) {
            throw new WorkspaceAiSettingIncompleteException();
        }
    }

    async createManyInTx(
        tx: IDatabaseTransactionClient,
        owners: IWorkspaceSettingOwner[]
    ): Promise<void> {
        await this.workspaceAiSettingRepository.createManyInTx(tx, owners);
    }

    async updateInTx(
        tx: IDatabaseTransactionClient,
        requestContext: IRequestContext,
        apiKeyContext: IApiKeyContext,
        authContext: IAuthJwtAccessContext,
        workspaceId: string,
        setting: IWorkspaceAiSetting,
        body: WorkspaceAiSettingUpdateRequestDto
    ): Promise<void> {
        const { aiEnabled, aiProvider, aiModel } = body;
        const key = this.toKey(workspaceId, body);
        await this.workspaceAiSettingRepository.updateInTx(
            tx,
            setting.id,
            { aiEnabled, aiProvider, aiModel },
            key
        );

        const entry = this.activityLogQueue.recordEffect(
            requestContext,
            apiKeyContext,
            authContext,
            null,
            {
                action: EnumActivityLogAction.workspaceAiSettingUpdated,
                userId: authContext.userId,
                createdBy: authContext.userId,
                workspaceId,
            }
        );
        await this.outboxService.addInTx(tx, entry);
    }

    async deleteManyByWorkspacesInTx(
        tx: IDatabaseTransactionClient,
        workspaceIds: string[]
    ): Promise<void> {
        await this.workspaceAiSettingRepository.deleteManyByWorkspacesInTx(
            tx,
            workspaceIds
        );
    }
}
