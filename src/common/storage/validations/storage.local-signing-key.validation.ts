import { z } from 'zod';
import { RequestOptionalEnvSchema } from '@common/request/validations/request.optional-env.validation';
import { StorageLocalSigningKeyMinLength } from '@common/storage/constants/storage.constant';

/** @public */
export const StorageLocalSigningKeySchema = z
    .string()
    .min(StorageLocalSigningKeyMinLength)
    .meta({
        description: 'Secret that signs the local driver links',
        example: 'A'.repeat(64),
    });

/** @public */
export const StorageOptionalEnvLocalSigningKeySchema =
    RequestOptionalEnvSchema.pipe(StorageLocalSigningKeySchema.nullable());
