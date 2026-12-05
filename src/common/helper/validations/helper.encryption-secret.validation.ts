import { HelperEncryptionSecretRegex } from '@common/helper/constants/helper.constant';
import { z } from 'zod';

/** @public */
export const HelperEncryptionSecretSchema = z
    .string()
    .length(64)
    .regex(HelperEncryptionSecretRegex)
    .meta({
        description: 'Encryption secret of exactly 64 base64url characters',
        example: 'A'.repeat(64),
    });
