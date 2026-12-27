import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import {
    EnumTermPolicyStatus,
    EnumTermPolicyType,
} from '@generated/prisma-client/client';
import { TermPolicyUserAcceptanceResponseSchema } from '@modules/term-policy/dtos/response/term-policy.user-acceptance.response.dto';

describe('TermPolicyUserAcceptanceResponseSchema', () => {
    const content = {
        key: 'term-policies/privacy/v1/en/asset.hbs',
        language: EnumMessageLanguage.en,
        contentType: 'text/plain',
        size: 1024,
        url: 'https://cdn.example.com/en.hbs',
    };
    const termPolicy = {
        id: 'term-policy-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        type: EnumTermPolicyType.privacy,
        status: EnumTermPolicyStatus.published,
        contents: [content],
        version: 1,
        publishedAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    const user = {
        id: 'user-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: null,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        name: 'Andre Christi',
        username: 'johnSmith123',
        photo: null,
    };
    const row = {
        id: 'acceptance-1',
        createdAt: new Date('2026-01-03T00:00:00.000Z'),
        createdBy: 'user-1',
        userId: 'user-1',
        user,
        termPolicyId: 'term-policy-1',
        termPolicy,
        acceptedAt: new Date('2026-01-03T00:00:00.000Z'),
    };

    it('parses a row into exactly the declared fields', () => {
        const result = TermPolicyUserAcceptanceResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('declares a user photo example with exactly the storage asset keys', () => {
        const example = TermPolicyUserAcceptanceResponseSchema.shape.user.meta()
            ?.example as { photo: Record<string, unknown> };

        expect(Object.keys(example.photo).sort()).toEqual([
            'contentType',
            'key',
            'size',
            'url',
        ]);
    });

    it('strips updatedAt, updatedBy, deletedAt and deletedBy inherited from DatabaseResponseSchema', () => {
        const result = TermPolicyUserAcceptanceResponseSchema.parse({
            ...row,
            updatedAt: new Date('2026-01-04T00:00:00.000Z'),
            updatedBy: 'user-1',
            deletedAt: null,
            deletedBy: null,
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(TermPolicyUserAcceptanceResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(
            TermPolicyUserAcceptanceResponseSchema.shape.createdAt.meta()
        ).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(
            TermPolicyUserAcceptanceResponseSchema.shape.createdBy.meta()
        ).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(
            TermPolicyUserAcceptanceResponseSchema.shape.userId.meta()
        ).toEqual({
            description:
                'Identifier of the user who accepted the terms or policy',
            example: expect.any(String),
        });
        expect(
            TermPolicyUserAcceptanceResponseSchema.shape.user.meta()
        ).toEqual({
            description: 'Embedded user who accepted the terms or policy',
            example: {
                id: expect.any(String),
                createdAt: expect.any(Date),
                createdBy: expect.any(String),
                updatedAt: expect.any(Date),
                updatedBy: expect.any(String),
                deletedAt: expect.any(Date),
                deletedBy: expect.any(String),
                name: expect.any(String),
                username: expect.any(String),
                photo: {
                    key: expect.any(String),
                    contentType: 'image/jpeg',
                    size: 48213,
                    url: expect.any(String),
                },
            },
        });
        expect(
            TermPolicyUserAcceptanceResponseSchema.shape.termPolicyId.meta()
        ).toEqual({
            description: 'Identifier of the terms or policy accepted',
            example: expect.any(String),
        });
        expect(
            TermPolicyUserAcceptanceResponseSchema.shape.termPolicy.meta()
        ).toEqual({
            description: 'Embedded terms or policy that was accepted',
            example: {
                id: expect.any(String),
                createdAt: expect.any(Date),
                createdBy: expect.any(String),
                updatedAt: expect.any(Date),
                updatedBy: expect.any(String),
                type: 'termsOfService',
                status: 'draft',
                contents: [],
                version: 1,
                publishedAt: '2023-01-01T00:00:00.000Z',
            },
        });
        expect(
            TermPolicyUserAcceptanceResponseSchema.shape.acceptedAt.meta()
        ).toEqual({
            description: 'Date when the terms or policy was accepted',
            example: expect.any(Date),
        });
    });
});
