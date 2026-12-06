import { HelperStringBase64UrlRegex } from '@common/helper/constants/helper.constant';
import { z } from 'zod';

/** @public */
export const HelperEncryptionSecretSchema = z
    .string()
    .length(64)
    .regex(HelperStringBase64UrlRegex)
    .meta({
        description: 'Encryption secret of exactly 64 base64url characters',
        example: 'A'.repeat(64),
    });
