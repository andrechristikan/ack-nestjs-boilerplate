import { EnumWorkspaceAiProvider } from '@generated/prisma-client/client';
import { WorkspaceAiSettingResponseSchema } from '@modules/workspace/dtos/response/workspace.ai-setting.response.dto';

describe('WorkspaceAiSettingResponseSchema', () => {
    const row = {
        aiEnabled: true,
        aiProvider: EnumWorkspaceAiProvider.anthropic,
        aiModel: 'claude-opus',
        aiApiKeyMasked: 'sk-**********a3F9',
    };

    it('parses a row into exactly the declared fields', () => {
        const result = WorkspaceAiSettingResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('allows a null mask, provider, and model', () => {
        const unset = {
            aiEnabled: false,
            aiProvider: null,
            aiModel: null,
            aiApiKeyMasked: null,
        };

        const result = WorkspaceAiSettingResponseSchema.parse(unset);

        expect(result).toEqual(unset);
    });

    it('strips an undeclared key, the encrypted key and the id included', () => {
        const result = WorkspaceAiSettingResponseSchema.parse({
            ...row,
            id: '64b7f0f2a1b2c3d4e5f60001',
            aiApiKeyEncrypted: 'ciphertext',
        });

        expect(result).toEqual(row);
    });

    it('rejects a row missing aiEnabled', () => {
        const result = WorkspaceAiSettingResponseSchema.safeParse({
            aiProvider: row.aiProvider,
            aiModel: row.aiModel,
            aiApiKeyMasked: row.aiApiKeyMasked,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['aiEnabled'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an unknown provider', () => {
        const result = WorkspaceAiSettingResponseSchema.safeParse({
            ...row,
            aiProvider: 'unknown',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['aiProvider'],
                code: 'invalid_value',
            }),
        ]);
    });
});
