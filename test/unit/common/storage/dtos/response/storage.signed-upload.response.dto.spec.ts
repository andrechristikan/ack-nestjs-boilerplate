import { StorageSignedUploadResponseSchema } from '@common/storage/dtos/response/storage.signed-upload.response.dto';

describe('StorageSignedUploadResponseSchema', () => {
    const signedUpload = {
        key: 'users/user-1/profile/upload.png',
        url: 'https://ack-private.s3.us-east-1.amazonaws.com/users/user-1/profile/upload.png?X-Amz-Signature=abc',
        method: 'PUT',
        headers: { 'content-type': 'image/png' },
        expiresInMs: 120000,
    };

    it('keeps the key, url, method, headers and lifetime', () => {
        const result = StorageSignedUploadResponseSchema.parse({
            ...signedUpload,
            bucket: 'ack-private',
            expiresAt: new Date('2026-01-01T00:10:00.000Z'),
        });

        expect(result).toEqual(signedUpload);
    });

    it('rejects a method other than PUT', () => {
        const result = StorageSignedUploadResponseSchema.safeParse({
            ...signedUpload,
            method: 'POST',
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['method'],
                code: 'invalid_value',
            }),
        ]);
    });

    it('requires the headers record', () => {
        const { headers: _headers, ...withoutHeaders } = signedUpload;

        const result =
            StorageSignedUploadResponseSchema.safeParse(withoutHeaders);

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['headers'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('rejects a header value that is not a string', () => {
        const result = StorageSignedUploadResponseSchema.safeParse({
            ...signedUpload,
            headers: { 'content-length': 10 },
        });

        expect(result.error?.issues).toEqual([
            expect.objectContaining({
                path: ['headers', 'content-length'],
                code: 'invalid_type',
            }),
        ]);
    });

    it('requires the lifetime as an integer', () => {
        const result = StorageSignedUploadResponseSchema.safeParse({
            ...signedUpload,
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
        expect(StorageSignedUploadResponseSchema.shape.key.meta()).toEqual({
            description: 'Upload key to send back on completion',
            example:
                'users/0199a7a4-7c1e-7cc3-9d6e-4a6b2f1f0c11/profile/0199a7a4-8f2d-7a10-b3c5-1d2e3f4a5b6c.jpg',
        });
        expect(StorageSignedUploadResponseSchema.shape.url.meta()).toEqual({
            description: 'Signed URL the file is uploaded to',
            example: 'https://storage.example.com/upload?signature=abc',
        });
        expect(StorageSignedUploadResponseSchema.shape.method.meta()).toEqual({
            description: 'HTTP method of the upload request',
            example: 'PUT',
        });
        expect(StorageSignedUploadResponseSchema.shape.headers.meta()).toEqual({
            description: 'Headers the upload request must send unchanged',
            example: { 'content-type': 'image/jpeg' },
        });
        expect(
            StorageSignedUploadResponseSchema.shape.expiresInMs.meta()
        ).toEqual({
            description: 'Lifetime of the signed URL in milliseconds',
            example: 120000,
        });
    });
});
