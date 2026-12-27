import { z } from 'zod';

/** @public */
export const StorageSignedUploadRequestSchema = z.strictObject({
    size: z.number().int().min(1).meta({
        description: 'Exact size in bytes of the file the client will upload',
        example: 102400,
    }),
});

/** @public */
export type StorageSignedUploadRequestDto = z.infer<
    typeof StorageSignedUploadRequestSchema
>;
