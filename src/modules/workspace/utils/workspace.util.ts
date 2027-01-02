import type { IUserCreateWithWorkspaceInput } from '@modules/user/interfaces/user.interface';
import type { IWorkspaceOwnedUser } from '@modules/workspace/interfaces/workspace.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class WorkspaceUtil {
    buildOwnedUsers(
        inputs: IUserCreateWithWorkspaceInput[],
        slugAttempt: number
    ): IWorkspaceOwnedUser[] {
        return inputs.map(({ userId, workspace }) => ({
            userId,
            workspaceId: workspace.workspaceId,
            name: workspace.name,
            slug: workspace.slugCandidates[slugAttempt]!,
        }));
    }

    countSlugAttempts(inputs: IUserCreateWithWorkspaceInput[]): number {
        return Math.min(
            ...inputs.map(({ workspace }) => workspace.slugCandidates.length)
        );
    }
}
