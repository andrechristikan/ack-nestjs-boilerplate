import { EnumMessageLanguage } from '@common/message/enums/message.enum';
import { z } from 'zod';

/** @public */
export const MessageLanguageSchema = z.enum(EnumMessageLanguage).meta({
    description: 'Message language',
    example: EnumMessageLanguage.en,
});
