import { z } from 'zod';
import { EnumWorkspaceAiProvider } from '@generated/prisma-client/client';

/** @public */
export const WorkspaceAiSettingResponseSchema = z.object({
    aiEnabled: z.boolean().meta({
        description: 'Whether AI is turned on for the workspace',
        example: true,
    }),
    aiProvider: z.enum(EnumWorkspaceAiProvider).nullable().meta({
        description: 'AI provider of the workspace, null when unset',
        example: EnumWorkspaceAiProvider.anthropic,
    }),
    aiModel: z.string().nullable().meta({
        description: 'AI model of the workspace, null when unset',
        example: 'claude-opus',
    }),
    aiApiKeyMasked: z.string().nullable().meta({
        description:
            'Mask of the stored AI API key (first 3 and last 4 characters), null when no key is stored; the key itself is never returned',
        example: 'sk-**********a3F9',
    }),
});

/** @public */
export type WorkspaceAiSettingResponseDto = z.infer<
    typeof WorkspaceAiSettingResponseSchema
>;
