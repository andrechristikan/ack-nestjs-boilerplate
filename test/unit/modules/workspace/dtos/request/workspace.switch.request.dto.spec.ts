import { WorkspaceSwitchRequestSchema } from '@modules/workspace/dtos/request/workspace.switch.request.dto';

describe('WorkspaceSwitchRequestSchema', () => {
    const payload = { workspaceId: '01920000-0000-7000-8000-6cd799439011' };

    it('parses a payload into exactly the declared fields', () => {
        const result = WorkspaceSwitchRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('rejects a workspaceId that is not a UUID', () => {
        const result = WorkspaceSwitchRequestSchema.safeParse({
            workspaceId: 'not-an-id',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['workspaceId'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = WorkspaceSwitchRequestSchema.safeParse({
            ...payload,
            extra: true,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });
});
