import { z } from 'zod';

/** @public */
export const StorageSignedDownloadResponseSchema = z.object({
    url: z.string().meta({
        description: 'Signed URL the private asset is downloaded from',
        example: 'https://storage.example.com/download?signature=abc',
    }),
    expiresAt: z.date().meta({
        description: 'Moment the signed URL stops being accepted',
        example: '2026-01-01T00:05:00.000Z',
    }),
});

/** @public */
export type StorageSignedDownloadResponseDto = z.infer<
    typeof StorageSignedDownloadResponseSchema
>;
