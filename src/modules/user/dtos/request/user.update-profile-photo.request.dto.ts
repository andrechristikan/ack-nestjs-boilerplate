import { StorageSignedUploadCompleteRequestSchema } from '@common/storage/dtos/request/storage.signed-upload-complete.request.dto';
import { z } from 'zod';

/** @public */
export const UserUpdateProfilePhotoRequestSchema =
    StorageSignedUploadCompleteRequestSchema.extend({
        key: StorageSignedUploadCompleteRequestSchema.shape.key.meta({
            description:
                'Key of the uploaded profile photo, as returned by the presign step',
        }),
    });

/** @public */
export type UserUpdateProfilePhotoRequestDto = z.infer<
    typeof UserUpdateProfilePhotoRequestSchema
>;
