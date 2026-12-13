import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { MockProxy } from 'vitest-mock-extended';
import { HelperEncryptionService } from '@common/helper/services/helper.encryption.service';
import { OutboxService } from '@common/outbox/services/outbox.service';
import { ActivityLogQueue } from '@modules/activity-log/queues/activity-log.queue';
import { WorkspaceAiSettingEncryptionPurpose } from '@modules/workspace/constants/workspace.constant';
import type { IWorkspaceAiSetting } from '@modules/workspace/interfaces/workspace.interface';
import { WorkspaceAiSettingRepository } from '@modules/workspace/repositories/workspace.ai-setting.repository';
import { WorkspaceAiSettingService } from '@modules/workspace/services/workspace.ai-setting.service';
import { buildConfigService } from '@test/unit/helpers/test.unit.config.helper';
import {
    TestUnitKitConfigValues,
    TestUnitKitEncryptionSecret,
    TestUnitKitProviders,
} from '@test/unit/helpers/test.unit.kit.helper';

export function buildWorkspaceAiSettingRow(
    overrides: Partial<IWorkspaceAiSetting> = {}
): IWorkspaceAiSetting {
    return {
        id: 'workspace-ai-setting-id',
        aiEnabled: false,
        aiProvider: null,
        aiModel: null,
        aiApiKeyEncrypted: null,
        ...overrides,
    };
}

export function encryptWorkspaceAiApiKey(
    plain: string,
    workspaceId: string
): string {
    return new HelperEncryptionService().aes256Encrypt(
        plain,
        TestUnitKitEncryptionSecret,
        WorkspaceAiSettingEncryptionPurpose,
        workspaceId
    );
}

export function decryptWorkspaceAiApiKey(
    encrypted: string,
    workspaceId: string
): string {
    return new HelperEncryptionService().aes256Decrypt(
        encrypted,
        TestUnitKitEncryptionSecret,
        WorkspaceAiSettingEncryptionPurpose,
        workspaceId
    );
}

export async function createWorkspaceAiSettingService(
    workspaceAiSettingRepository: MockProxy<WorkspaceAiSettingRepository>,
    outboxService: MockProxy<OutboxService>,
    activityLogQueue: MockProxy<ActivityLogQueue>
): Promise<WorkspaceAiSettingService> {
    const module = await Test.createTestingModule({
        providers: [
            WorkspaceAiSettingService,
            {
                provide: WorkspaceAiSettingRepository,
                useValue: workspaceAiSettingRepository,
            },
            { provide: OutboxService, useValue: outboxService },
            { provide: ActivityLogQueue, useValue: activityLogQueue },
            ...TestUnitKitProviders,
            {
                provide: ConfigService,
                useValue: buildConfigService({
                    ...TestUnitKitConfigValues,
                    'workspace.encryptionSecret': TestUnitKitEncryptionSecret,
                }),
            },
        ],
    }).compile();

    return module.get(WorkspaceAiSettingService);
}
