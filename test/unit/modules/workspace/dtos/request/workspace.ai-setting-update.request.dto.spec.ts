import { EnumWorkspaceAiProvider } from '@generated/prisma-client/client';
import { WorkspaceAiSettingUpdateRequestSchema } from '@modules/workspace/dtos/request/workspace.ai-setting-update.request.dto';

describe('WorkspaceAiSettingUpdateRequestSchema', () => {
    const payload = {
        aiEnabled: true,
        aiProvider: EnumWorkspaceAiProvider.anthropic,
        aiModel: 'claude-opus',
        aiApiKey: 'sk-ant-api03-abcdefghijklmnop-a3F9',
    };

    it('parses a payload with a key into exactly the declared fields', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses a payload without a key', () => {
        const { aiApiKey: _aiApiKey, ...withoutKey } = payload;

        const result = WorkspaceAiSettingUpdateRequestSchema.parse(withoutKey);

        expect(result).toEqual(withoutKey);
    });

    it('parses a null provider and a null model', () => {
        const cleared = {
            aiEnabled: false,
            aiProvider: null,
            aiModel: null,
        };

        const result = WorkspaceAiSettingUpdateRequestSchema.parse(cleared);

        expect(result).toEqual(cleared);
    });

    it('trims the model', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.parse({
            ...payload,
            aiModel: '  claude-opus  ',
        });

        expect(result.aiModel).toBe('claude-opus');
    });

    it('takes the key as sent, spaces included', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.parse({
            ...payload,
            aiApiKey: ' sk-key ',
        });

        expect(result.aiApiKey).toBe(' sk-key ');
    });

    it('rejects a missing aiEnabled', () => {
        const { aiEnabled: _aiEnabled, ...withoutEnabled } = payload;

        const result =
            WorkspaceAiSettingUpdateRequestSchema.safeParse(withoutEnabled);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['aiEnabled'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects an unknown provider', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.safeParse({
            ...payload,
            aiProvider: 'unknown',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['aiProvider'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects an empty model', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.safeParse({
            ...payload,
            aiModel: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['aiModel'], code: 'too_small' }),
        ]);
    });

    it('rejects a 101-character model', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.safeParse({
            ...payload,
            aiModel: 'm'.repeat(101),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['aiModel'], code: 'too_big' }),
        ]);
    });

    it('rejects an empty key', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.safeParse({
            ...payload,
            aiApiKey: '',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['aiApiKey'], code: 'too_small' }),
        ]);
    });

    it('rejects a 501-character key', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.safeParse({
            ...payload,
            aiApiKey: 'k'.repeat(501),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['aiApiKey'], code: 'too_big' }),
        ]);
    });

    it('rejects an extra field', () => {
        const result = WorkspaceAiSettingUpdateRequestSchema.safeParse({
            ...payload,
            aiApiKeyMasked: 'sk-**********a3F9',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ code: 'unrecognized_keys' }),
        ]);
    });
});
