import { z } from 'zod';
import { StorageObjectKeySchema } from '@common/storage/validations/storage.object-key.validation';
import { TermPolicyContentPresignRequestSchema } from '@modules/term-policy/dtos/request/term-policy.content-presign.request.dto';

/** @public */
export const TermPolicyContentRequestSchema =
    TermPolicyContentPresignRequestSchema.pick({
        language: true,
    }).extend({
        key: StorageObjectKeySchema.meta({
            description: 'Key of the term document in storage',
            example:
                'term-policies/privacy/v1/en/0199a7a4-8f2d-7a10-b3c5-1d2e3f4a5b6c.hbs',
        }),
    });

/** @public */
export type TermPolicyContentRequestDto = z.infer<
    typeof TermPolicyContentRequestSchema
>;
