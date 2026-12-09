import { z } from 'zod';
import { faker } from '@faker-js/faker';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';

/** @public */
export const WorkspaceSwitchRequestSchema = z.strictObject({
    workspaceId: DatabaseMongoIdSchema.meta({
        description:
            'Workspace to switch into; caller must already be a member',
        example: faker.database.mongodbObjectId(),
    }),
});

/** @public */
export type WorkspaceSwitchRequestDto = z.infer<
    typeof WorkspaceSwitchRequestSchema
>;
