import { z } from 'zod';
import { StorageSignedUploadCompleteRequestSchema } from '@common/storage/dtos/request/storage.signed-upload-complete.request.dto';
import { TermPolicyContentPresignRequestSchema } from '@modules/term-policy/dtos/request/term-policy.content-presign.request.dto';

/** @public */
export const TermPolicyContentRequestSchema =
    TermPolicyContentPresignRequestSchema.pick({
        language: true,
    }).extend({
        key: StorageSignedUploadCompleteRequestSchema.shape.key.meta({
            description: 'Key of the term document in storage',
            example: 'term-policies/privacy/v1/en.hbs',
        }),
    });

/** @public */
export type TermPolicyContentRequestDto = z.infer<
    typeof TermPolicyContentRequestSchema
>;
