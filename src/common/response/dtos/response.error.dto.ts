import { z } from 'zod';
import { MessageValidationErrorSchema } from '@common/message/dtos/message.validation-error.dto';
import { MessageValidationImportErrorSchema } from '@common/message/dtos/message.validation-import-error.dto';
import { ResponseSchema } from '@common/response/dtos/response.dto';

/** @public */
export const ResponseErrorSchema = ResponseSchema.extend({
    data: z
        .unknown()
        .optional()
        .meta({
            description:
                'Data an HTTP exception carries in its response object; absent on every other error',
            example: { key: 'value' },
        }),
    module: z.string().optional().meta({
        description: 'Owning module of the error',
        example: 'user',
    }),
    statusCodeKey: z.string().optional().meta({
        description: 'Status-code enum key of the error',
        example: 'notFound',
    }),
    errors: z
        .union([
            z.array(MessageValidationErrorSchema),
            z.array(MessageValidationImportErrorSchema),
        ])
        .optional()
        .meta({
            description:
                'Field errors of a request body, or row errors of an imported file',
        }),
});

/** @public */
export type ResponseErrorDto = z.infer<typeof ResponseErrorSchema>;
