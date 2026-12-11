import { HealthStorageResponseSchema } from '@modules/health/dtos/response/health.storage.response.dto';
import { EnumHealthStatus } from '@modules/health/enums/health.enum';

describe('HealthStorageResponseSchema', () => {
    const payload = {
        status: EnumHealthStatus.ok,
        info: {
            storagePublic: { status: 'up' },
            storagePrivate: { status: 'up' },
        },
        error: {},
        details: {
            storagePublic: { status: 'up' },
            storagePrivate: { status: 'up' },
        },
    };

    it('parses a payload into exactly the declared fields', () => {
        const result = HealthStorageResponseSchema.parse(payload);

        expect(result).toEqual(payload);
    });

    it('strips an undeclared key', () => {
        const result = HealthStorageResponseSchema.parse({
            ...payload,
            extra: 'unexpected',
        });

        expect(result).toEqual(payload);
    });

    it('parses a payload with info and error omitted', () => {
        const { info: _info, error: _error, ...withoutOptional } = payload;

        const result = HealthStorageResponseSchema.parse(withoutOptional);

        expect(result).toEqual(withoutOptional);
    });

    it('rejects an invalid status value', () => {
        const result = HealthStorageResponseSchema.safeParse({
            ...payload,
            status: 'invalid',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['status'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('rejects a missing details field', () => {
        const { details: _details, ...withoutDetails } = payload;

        const result = HealthStorageResponseSchema.safeParse(withoutDetails);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['details'],
                code: 'invalid_type',
            }),
        ]);
    });
});
