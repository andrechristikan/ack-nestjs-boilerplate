import { z } from 'zod';
import { StorageSignedUploadRequestSchema } from '@common/storage/dtos/request/storage.signed-upload.request.dto';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { TermPolicyAcceptRequestSchema } from '@modules/term-policy/dtos/request/term-policy.accept.request.dto';

/** @public */
export const TermPolicyContentPresignRequestSchema =
    StorageSignedUploadRequestSchema.extend({
        type: TermPolicyAcceptRequestSchema.shape.type,
        language: z.enum(EnumMessageLanguage).meta({
            description: 'Language of the term document',
            example: EnumMessageLanguage.en,
        }),
        version: z.number().int().min(1).meta({
            description: 'Version of the terms policy',
            example: 1,
        }),
    });

/** @public */
export type TermPolicyContentPresignRequestDto = z.infer<
    typeof TermPolicyContentPresignRequestSchema
>;
