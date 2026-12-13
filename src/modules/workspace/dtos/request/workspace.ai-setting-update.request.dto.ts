import { z } from 'zod';
import { EnumWorkspaceAiProvider } from '@generated/prisma-client/client';
import {
    WorkspaceAiSettingApiKeyMaxLength,
    WorkspaceAiSettingModelMaxLength,
} from '@modules/workspace/constants/workspace.constant';

/** @public */
export const WorkspaceAiSettingUpdateRequestSchema = z.strictObject({
    aiEnabled: z.boolean().meta({
        description:
            'Whether AI is turned on; on needs a provider, a model, and a key (sent or stored), and off removes the stored key',
        example: true,
    }),
    aiProvider: z.enum(EnumWorkspaceAiProvider).nullable().meta({
        description: 'AI provider; null clears it',
        example: EnumWorkspaceAiProvider.anthropic,
    }),
    aiModel: z
        .string()
        .trim()
        .min(1)
        .max(WorkspaceAiSettingModelMaxLength)
        .nullable()
        .meta({
            description: 'AI model; null clears it',
            example: 'claude-opus',
        }),
    aiApiKey: z
        .string()
        .min(1)
        .max(WorkspaceAiSettingApiKeyMaxLength)
        .optional()
        .meta({
            description:
                'AI API key; leave it out to keep the stored key, send it only while AI is on',
            example: 'sk-ant-api03-abcdefghijklmnop-a3F9',
        }),
});

/** @public */
export type WorkspaceAiSettingUpdateRequestDto = z.infer<
    typeof WorkspaceAiSettingUpdateRequestSchema
>;
