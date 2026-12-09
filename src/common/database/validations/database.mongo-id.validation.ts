import { DatabaseMongoIdRegex } from '@common/database/constants/database.constant';
import { faker } from '@faker-js/faker';
import { z } from 'zod';

/** @public */
export const DatabaseMongoIdSchema = z
    .string()
    .length(24)
    .regex(DatabaseMongoIdRegex)
    .meta({
        description: 'MongoDB ObjectId',
        example: faker.database.mongodbObjectId(),
    });
