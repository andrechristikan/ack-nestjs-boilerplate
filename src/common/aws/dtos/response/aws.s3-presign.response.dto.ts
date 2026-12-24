import { z } from 'zod';
import { faker } from '@faker-js/faker';

/** @public */
export const AwsS3PresignResponseSchema = z.object({
    key: z.string().meta({
        description: 'S3 object key/path',
        example: faker.system.filePath(),
    }),
    mime: z.string().meta({
        description:
            'MIME type of the object; an upload sends it, unchanged, as the Content-Type header of the PUT',
        example: 'image/jpeg',
    }),
    extension: z.string().meta({
        description: 'File extension',
        example: 'jpg',
    }),
    presignUrl: z.string().meta({
        description:
            'Presigned URL of the object in S3: a PUT on an upload route, a GET on a read route',
        example: faker.internet.url(),
    }),
    expiresInSeconds: z.number().meta({
        description: 'Lifetime of the presigned URL in seconds',
        example: 1800,
    }),
});

/** @public */
export type AwsS3PresignResponseDto = z.infer<
    typeof AwsS3PresignResponseSchema
>;
