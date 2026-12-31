import { faker } from '@faker-js/faker';
import { z } from 'zod';

/** @public */
export const DatabaseUuidSchema = z.uuid().meta({
    description: 'UUID',
    example: faker.string.uuid(),
});
