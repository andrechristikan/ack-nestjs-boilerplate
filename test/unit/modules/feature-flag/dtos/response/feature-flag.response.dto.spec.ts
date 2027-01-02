import { FeatureFlagResponseSchema } from '@modules/feature-flag/dtos/response/feature-flag.response.dto';

describe('FeatureFlagResponseSchema', () => {
    const createdAt = new Date('2026-01-02T03:04:05.000Z');
    const updatedAt = new Date('2026-01-03T03:04:05.000Z');

    const row = {
        id: '507f1f77bcf86cd799439011',
        createdAt,
        createdBy: '507f1f77bcf86cd799439012',
        updatedAt,
        updatedBy: '507f1f77bcf86cd799439012',
        key: 'loginWithGoogle',
        isEnable: true,
        targetUserIds: ['507f1f77bcf86cd799439013'],
        rolloutPercent: 50,
        description: 'Allows login with Google',
        metadata: { newFeature: true },
    };

    it('parses a row into exactly the declared fields', () => {
        const result = FeatureFlagResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses null createdBy, updatedBy, and metadata', () => {
        const result = FeatureFlagResponseSchema.parse({
            ...row,
            createdBy: null,
            updatedBy: null,
            metadata: null,
        });

        expect(result).toEqual({
            ...row,
            createdBy: null,
            updatedBy: null,
            metadata: null,
        });
    });

    it('strips deletedAt and deletedBy', () => {
        const result = FeatureFlagResponseSchema.parse({
            ...row,
            deletedAt: new Date('2026-01-04T00:00:00.000Z'),
            deletedBy: '507f1f77bcf86cd799439014',
        });

        expect(result).toEqual(row);
    });

    it('rejects a createdAt that is not a Date', () => {
        const result = FeatureFlagResponseSchema.safeParse({
            ...row,
            createdAt: createdAt.toISOString(),
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['createdAt'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('keeps rolloutPercent and description', () => {
        const result = FeatureFlagResponseSchema.parse(row);

        expect(result.rolloutPercent).toBe(50);
        expect(result.description).toBe('Allows login with Google');
    });

    it('rejects a rolloutPercent of 101', () => {
        const result = FeatureFlagResponseSchema.safeParse({
            ...row,
            rolloutPercent: 101,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['rolloutPercent'],
                code: 'too_big',
            }),
        ]);
    });

    it('rejects a missing targetUserIds', () => {
        const { targetUserIds: _targetUserIds, ...rest } = row;

        const result = FeatureFlagResponseSchema.safeParse(rest);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['targetUserIds'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(FeatureFlagResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(FeatureFlagResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(FeatureFlagResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(FeatureFlagResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(FeatureFlagResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(FeatureFlagResponseSchema.shape.key.meta()).toEqual({
            description: 'Feature flag key',
            example: 'loginWithGoogle',
        });
        expect(FeatureFlagResponseSchema.shape.isEnable.meta()).toEqual({
            description: 'Feature flag status',
            example: true,
        });
        expect(FeatureFlagResponseSchema.shape.targetUserIds.meta()).toEqual({
            description: 'Target user ids allow-list that bypasses rollout',
            example: [expect.any(String)],
        });
        expect(FeatureFlagResponseSchema.shape.rolloutPercent.meta()).toEqual({
            description: 'Percentage of callers that receive the feature',
            example: 50,
        });
        expect(FeatureFlagResponseSchema.shape.description.meta()).toEqual({
            description: 'Feature flag description',
            example: 'Allows login with Google',
        });
        expect(
            FeatureFlagResponseSchema.shape.metadata.unwrap().meta()
        ).toEqual({
            type: 'object',
            description: 'Feature flag metadata in JSON format',
            example: { newFeature: true },
        });
    });
});
