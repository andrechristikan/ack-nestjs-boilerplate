import { EnumWorkspaceMemberRole } from '@generated/prisma-client/client';
import type { Prisma } from '@generated/prisma-client/client';
import { HttpStatus } from '@nestjs/common';
import type { IDocResponseEntry } from '@common/doc/interfaces/doc.interface';
import { EnumProjectStatusCodeError } from '@modules/project/enums/project.status-code.enum';
import { EnumWorkspaceStatusCodeError } from '@modules/workspace/enums/workspace.status-code.enum';
import { UserRefSelect } from '@modules/user/constants/user.constant';

/** @public */
export const ProjectSlugRegex = /^[0-9a-z-]+$/;

/** @public */
export const ProjectRoleMetaKey = 'ProjectRoleMetaKey';

/** @public */
export const ProjectContextStoreKey = 'ProjectContextStoreKey';

/** @public */
export const ProjectRefSelect = {
    id: true,
    workspaceId: true,
} satisfies Prisma.ProjectSelect;

/** @public */
export const ProjectMemberUserSelect = {
    ...UserRefSelect,
    email: true,
} satisfies Prisma.UserSelect;

/** @public */
export const ProjectMemberWithUserInclude = {
    user: { select: ProjectMemberUserSelect },
} satisfies Prisma.ProjectMemberInclude;

/** @public */
export const ProjectBypassRoles: ReadonlySet<EnumWorkspaceMemberRole> = new Set(
    [EnumWorkspaceMemberRole.owner, EnumWorkspaceMemberRole.admin]
);

/** @public */
export const ProjectProtectedDocErrors: IDocResponseEntry[] = [
    {
        httpStatus: HttpStatus.NOT_FOUND,
        statusCode: EnumProjectStatusCodeError.notFound,
        messagePath: 'project.error.notFound',
    },
    {
        httpStatus: HttpStatus.FORBIDDEN,
        statusCode: EnumProjectStatusCodeError.memberForbidden,
        messagePath: 'project.error.memberForbidden',
    },
    {
        httpStatus: HttpStatus.FORBIDDEN,
        statusCode: EnumWorkspaceStatusCodeError.guardMissing,
        messagePath: 'workspace.error.guardMissing',
    },
];

/** @public */
export const ProjectRoleProtectedDocErrors: IDocResponseEntry[] = [
    {
        httpStatus: HttpStatus.NOT_FOUND,
        statusCode: EnumProjectStatusCodeError.notFound,
        messagePath: 'project.error.notFound',
    },
    {
        httpStatus: HttpStatus.FORBIDDEN,
        statusCode: EnumProjectStatusCodeError.memberForbidden,
        messagePath: 'project.error.memberForbidden',
    },
    {
        httpStatus: HttpStatus.FORBIDDEN,
        statusCode: EnumProjectStatusCodeError.roleForbidden,
        messagePath: 'project.error.roleForbidden',
    },
    {
        httpStatus: HttpStatus.FORBIDDEN,
        statusCode: EnumWorkspaceStatusCodeError.guardMissing,
        messagePath: 'workspace.error.guardMissing',
    },
];
