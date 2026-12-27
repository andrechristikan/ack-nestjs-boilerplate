import { z } from 'zod';
import { StorageAssetResponseSchema } from '@common/storage/dtos/response/storage.asset.response.dto';
import { EnumMessageLanguage } from '@common/message/enums/message.enum';

/** @public */
export const TermPolicyContentSchema = StorageAssetResponseSchema.extend({
    language: z.enum(EnumMessageLanguage).meta({
        description: 'Language of the term document',
        example: EnumMessageLanguage.en,
    }),
});

/** @public */
export type TermPolicyContentDto = z.infer<typeof TermPolicyContentSchema>;
