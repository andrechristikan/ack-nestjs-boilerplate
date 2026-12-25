import { EnumAwsS3Accessibility } from '@generated/prisma-client/client';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import {
    EnumTermPolicyStatus,
    EnumTermPolicyType,
} from '@generated/prisma-client/client';
import { TermPolicyResponseSchema } from '@modules/term-policy/dtos/response/term-policy.response.dto';

describe('TermPolicyResponseSchema', () => {
    const content = {
        bucket: 'sample-bucket',
        key: 'term-policies/privacy/v1/en.hbs',
        cdnUrl: 'https://cdn.example.com/en.hbs',
        completedUrl: 'https://cdn.example.com/en.hbs',
        mime: 'text/plain',
        extension: 'hbs',
        access: EnumAwsS3Accessibility.public,
        size: 1024,
        language: EnumMessageLanguage.en,
    };
    const row = {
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

    it('parses a row into exactly the declared fields', () => {
        const result = TermPolicyResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('parses a null publishedAt for a draft row', () => {
        const result = TermPolicyResponseSchema.parse({
            ...row,
            status: EnumTermPolicyStatus.draft,
            publishedAt: null,
        });

        expect(result.publishedAt).toBeNull();
    });

    it('strips deletedAt and deletedBy inherited from DatabaseResponseSchema', () => {
        const result = TermPolicyResponseSchema.parse({
            ...row,
            deletedAt: null,
            deletedBy: null,
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(TermPolicyResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(TermPolicyResponseSchema.shape.createdAt.meta()).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(TermPolicyResponseSchema.shape.createdBy.meta()).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(TermPolicyResponseSchema.shape.updatedAt.meta()).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(TermPolicyResponseSchema.shape.updatedBy.meta()).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(TermPolicyResponseSchema.shape.type.meta()).toEqual({
            description: 'Type of terms or policy',
            example: 'termsOfService',
        });
        expect(TermPolicyResponseSchema.shape.status.meta()).toEqual({
            description: 'Status of terms or policy',
            example: 'draft',
        });
        expect(TermPolicyResponseSchema.shape.contents.meta()).toEqual({
            description: 'Localized contents of the terms or policy',
            example: [],
        });
        expect(TermPolicyResponseSchema.shape.version.meta()).toEqual({
            description: 'Version of the terms or policy',
            example: 1,
        });
        expect(TermPolicyResponseSchema.shape.publishedAt.meta()).toEqual({
            description: 'Published date of the terms or policy',
            example: '2023-01-01T00:00:00.000Z',
        });
    });
});
