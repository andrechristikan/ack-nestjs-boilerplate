import { z } from 'zod';
import {
    StorageObjectKeyMaxLength,
    StorageObjectKeyRegex,
    StorageObjectKeyStructureInvalidRegex,
} from '@common/storage/constants/storage.constant';

/** @public */
export const StorageObjectKeySchema = z
    .string()
    .min(1)
    .max(StorageObjectKeyMaxLength)
    .regex(StorageObjectKeyRegex)
    .refine(key => !StorageObjectKeyStructureInvalidRegex.test(key));
