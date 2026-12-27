import { z } from 'zod';

/** @public */
export const StorageSignedDownloadResponseSchema = z.object({
    url: z.string().meta({
        description: 'Signed URL the private asset is downloaded from',
        example: 'https://storage.example.com/download?signature=abc',
    }),
    expiresInMs: z.number().int().meta({
        description: 'Lifetime of the signed URL in milliseconds',
        example: 300000,
    }),
});

/** @public */
export type StorageSignedDownloadResponseDto = z.infer<
    typeof StorageSignedDownloadResponseSchema
>;
