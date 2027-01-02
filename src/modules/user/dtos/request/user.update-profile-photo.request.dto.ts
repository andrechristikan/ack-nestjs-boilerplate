import { StorageSignedUploadCompleteRequestSchema } from '@common/storage/dtos/request/storage.signed-upload-complete.request.dto';
import { StorageObjectKeySchema } from '@common/storage/validations/storage.object-key.validation';
import { z } from 'zod';

/** @public */
export const UserUpdateProfilePhotoRequestSchema =
    StorageSignedUploadCompleteRequestSchema.extend({
        key: StorageObjectKeySchema.meta({
            description:
                'Key of the uploaded profile photo, as returned by the presign step',
            example:
                'users/507f1f77bcf86cd799439011/profile/aB3xY9zQ1mN7pR2sT4vW.jpg',
        }),
    });

/** @public */
export type UserUpdateProfilePhotoRequestDto = z.infer<
    typeof UserUpdateProfilePhotoRequestSchema
>;
