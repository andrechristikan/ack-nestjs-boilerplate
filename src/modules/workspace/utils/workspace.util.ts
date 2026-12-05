import { HelperStringService } from '@common/helper/services/helper.string.service';
import { EnumWorkspaceMemberRole } from '@generated/prisma-client/client';
import type { WorkspaceMember } from '@generated/prisma-client/client';
import { EnumUserCreateWorkspaceContextType } from '@modules/user/enums/user.enum';
import type { IUserCreateWithWorkspaceInput } from '@modules/user/interfaces/user.interface';
import type {
    IWorkspaceMember,
    IWorkspaceOwnedUser,
} from '@modules/workspace/interfaces/workspace.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class WorkspaceUtil {
    constructor(private readonly helperStringService: HelperStringService) {}

    managesMembers(workspaceMember: WorkspaceMember): boolean {
        return (
            workspaceMember.role === EnumWorkspaceMemberRole.owner ||
            workspaceMember.role === EnumWorkspaceMemberRole.admin
        );
    }

    toCensoredMember(member: IWorkspaceMember): IWorkspaceMember {
        const email = this.helperStringService.censorEmail(member.user.email);

        return { ...member, user: { ...member.user, email } };
    }

    buildOwnedUsers(
        inputs: IUserCreateWithWorkspaceInput[],
        slugAttempt: number
    ): IWorkspaceOwnedUser[] {
        return inputs.flatMap(input => {
            if (
                input.workspaceContext.type !==
                EnumUserCreateWorkspaceContextType.personal
            ) {
                return [];
            }

            return [
                {
                    userId: input.userId,
                    workspaceId: input.workspaceContext.workspaceId,
                    name: input.workspaceContext.name,
                    slug: input.workspaceContext.slugCandidates[slugAttempt]!,
                },
            ];
        });
    }

    countSlugAttempts(inputs: IUserCreateWithWorkspaceInput[]): number {
        const slugAttemptCount = inputs.reduce((min, input) => {
            if (
                input.workspaceContext.type !==
                EnumUserCreateWorkspaceContextType.personal
            ) {
                return min;
            }

            return Math.min(min, input.workspaceContext.slugCandidates.length);
        }, Number.POSITIVE_INFINITY);

        return Number.isFinite(slugAttemptCount) ? slugAttemptCount : 1;
    }
}
