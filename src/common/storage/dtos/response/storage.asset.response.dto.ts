import { z } from 'zod';
import { StorageAssetExample } from '@common/storage/constants/storage.constant';

/** @public */
export const StorageAssetResponseSchema = z.object({
    key: z.string().meta({
        description: 'Object key of the stored asset',
        example: StorageAssetExample.key,
    }),
    contentType: z.string().meta({
        description: 'Content type detected from the stored bytes',
        example: StorageAssetExample.contentType,
    }),
    url: z.string().nullable().meta({
        description:
            'Public URL of a public asset; null for a private asset, which is delivered through a signed download',
        example: StorageAssetExample.url,
    }),
});

/** @public */
export type StorageAssetResponseDto = z.infer<
    typeof StorageAssetResponseSchema
>;
