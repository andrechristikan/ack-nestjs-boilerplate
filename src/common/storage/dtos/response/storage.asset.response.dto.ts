import { z } from 'zod';
import { faker } from '@faker-js/faker';

/** @public */
export const StorageAssetResponseSchema = z.object({
    key: z.string().meta({
        description: 'Object key of the stored asset',
        example: faker.system.filePath(),
    }),
    contentType: z.string().meta({
        description: 'Content type detected from the stored bytes',
        example: 'image/jpeg',
    }),
    size: z.number().int().meta({
        description: 'Size of the stored object in bytes',
        example: 48213,
    }),
    url: z
        .string()
        .nullable()
        .meta({
            description:
                'Public URL of a public asset; null for a private asset, which is delivered through a signed download',
            example: `${faker.internet.url()}/${faker.system.filePath()}`,
        }),
});

/** @public */
export type StorageAssetResponseDto = z.infer<
    typeof StorageAssetResponseSchema
>;
