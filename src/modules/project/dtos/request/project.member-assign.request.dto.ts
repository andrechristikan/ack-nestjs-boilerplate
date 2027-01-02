import { z } from 'zod';
import { faker } from '@faker-js/faker';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import { EnumProjectMemberRole } from '@generated/prisma-client/client';

/** @public */
export const ProjectMemberAssignRequestSchema = z.strictObject({
    userId: DatabaseMongoIdSchema.meta({
        description:
            'User id to assign to the project; must already be a member of the parent workspace',
        example: faker.database.mongodbObjectId(),
    }),
    role: z.enum(EnumProjectMemberRole).meta({
        description:
            'Project member role; assigning admin requires the caller to be workspace owner or admin',
        example: EnumProjectMemberRole.member,
    }),
});

/** @public */
export type ProjectMemberAssignRequestDto = z.infer<
    typeof ProjectMemberAssignRequestSchema
>;
