import { z } from 'zod';
import { faker } from '@faker-js/faker';
import { DatabaseUuidSchema } from '@common/database/validations/database.uuid.validation';

/** @public */
export const WorkspaceTransferOwnershipRequestSchema = z.strictObject({
    targetUserId: DatabaseUuidSchema.meta({
        description:
            'User to transfer ownership to; must already be a workspace member',
        example: faker.string.uuid(),
    }),
});

/** @public */
export type WorkspaceTransferOwnershipRequestDto = z.infer<
    typeof WorkspaceTransferOwnershipRequestSchema
>;
