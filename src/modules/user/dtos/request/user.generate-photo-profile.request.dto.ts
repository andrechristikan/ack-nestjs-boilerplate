import { EnumFileExtensionImage } from '@common/file/enums/file.enum';
import { StorageSignedUploadRequestSchema } from '@common/storage/dtos/request/storage.signed-upload.request.dto';
import { z } from 'zod';

/** @public */
export const UserGeneratePhotoProfileRequestSchema =
    StorageSignedUploadRequestSchema.extend({
        extension: z.enum(EnumFileExtensionImage).meta({
            description: 'Image file extension of the profile photo',
            default: EnumFileExtensionImage.jpg,
            example: EnumFileExtensionImage.jpg,
        }),
    });

/** @public */
export type UserGeneratePhotoProfileRequestDto = z.infer<
    typeof UserGeneratePhotoProfileRequestSchema
>;
