import { UserExportRequestSchema } from '@modules/user/dtos/request/user.export.request.dto';

describe('UserExportRequestSchema', () => {
    const payload = {
        status: 'active,inactive',
        roleId: '019b0000-0000-7000-8000-000000000011',
        countryId: '019b0000-0000-7000-8000-000000000012',
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = UserExportRequestSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('parses an empty payload', () => {
        const result = UserExportRequestSchema.parse({});

        expect(result).toEqual({});
    });

    it('rejects a roleId that is not a UUID', () => {
        const result = UserExportRequestSchema.safeParse({
            ...payload,
            roleId: 'abc',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['roleId'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects a countryId that is not a UUID', () => {
        const result = UserExportRequestSchema.safeParse({
            ...payload,
            countryId: 'abc',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['countryId'],
                code: 'invalid_format',
            }),
        ]);
    });

    it('rejects an undeclared key', () => {
        const result = UserExportRequestSchema.safeParse({
            ...payload,
            search: 'john',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: [], code: 'unrecognized_keys' }),
        ]);
    });

    it('accepts a status of 256 characters and rejects one of 257', () => {
        expect(() =>
            UserExportRequestSchema.parse({ status: 'a'.repeat(256) })
        ).not.toThrow();
        const result = UserExportRequestSchema.safeParse({
            status: 'a'.repeat(257),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({ path: ['status'], code: 'too_big' }),
        ]);
    });
});
