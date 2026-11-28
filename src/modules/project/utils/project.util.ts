import { HelperStringService } from '@common/helper/services/helper.string.service';
import type { WorkspaceMember } from '@generated/prisma-client/client';
import { ProjectBypassRoles } from '@modules/project/constants/project.constant';
import type {
    IProjectMember,
    IProjectMemberActor,
} from '@modules/project/interfaces/project.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ProjectUtil {
    constructor(private readonly helperStringService: HelperStringService) {}

    hasWorkspaceBypass(workspaceMember: WorkspaceMember): boolean {
        return ProjectBypassRoles.has(workspaceMember.role);
    }

    mapMemberActor(workspaceMember: WorkspaceMember): IProjectMemberActor {
        const hasWorkspaceBypass = this.hasWorkspaceBypass(workspaceMember);

        return { hasWorkspaceBypass };
    }

    toCensoredMember(member: IProjectMember): IProjectMember {
        const email = this.helperStringService.censorEmail(member.user.email);

        return { ...member, user: { ...member.user, email } };
    }
}
