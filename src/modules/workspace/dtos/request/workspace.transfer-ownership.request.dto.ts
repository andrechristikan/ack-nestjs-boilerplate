import { z } from 'zod';
import { faker } from '@faker-js/faker';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';

/** @public */
export const WorkspaceTransferOwnershipRequestSchema = z.strictObject({
    targetUserId: DatabaseMongoIdSchema.meta({
        description:
            'User to transfer ownership to; must already be a workspace member',
        example: faker.database.mongodbObjectId(),
    }),
});

/** @public */
export type WorkspaceTransferOwnershipRequestDto = z.infer<
    typeof WorkspaceTransferOwnershipRequestSchema
>;
