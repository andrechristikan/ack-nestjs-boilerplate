import { StorageSignedDownloadResponseSchema } from '@common/storage/dtos/response/storage.signed-download.response.dto';

describe('StorageSignedDownloadResponseSchema', () => {
    const signedDownload = {
        url: 'https://ack-private.s3.us-east-1.amazonaws.com/term-policies/privacy/v1/en/content.hbs?X-Amz-Signature=abc',
        expiresInMs: 300000,
    };

    it('keeps the url and lifetime and strips undeclared fields', () => {
        const result = StorageSignedDownloadResponseSchema.parse({
            ...signedDownload,
            key: 'term-policies/privacy/v1/en/content.hbs',
            expiresAt: new Date('2026-01-01T00:05:00.000Z'),
        });

        expect(result).toEqual(signedDownload);
    });

    it('requires the lifetime', () => {
        const result = StorageSignedDownloadResponseSchema.safeParse({
            url: signedDownload.url,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['expiresInMs'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects a lifetime that is not an integer', () => {
        const result = StorageSignedDownloadResponseSchema.safeParse({
            ...signedDownload,
            expiresInMs: 1.5,
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['expiresInMs'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('declares the description and example of every field', () => {
        expect(StorageSignedDownloadResponseSchema.shape.url.meta()).toEqual({
            description: 'Signed URL the private asset is downloaded from',
            example: 'https://storage.example.com/download?signature=abc',
        });
        expect(
            StorageSignedDownloadResponseSchema.shape.expiresInMs.meta()
        ).toEqual({
            description: 'Lifetime of the signed URL in milliseconds',
            example: 300000,
        });
    });
});
