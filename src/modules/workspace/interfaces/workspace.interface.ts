import type { IOutboxEffect } from '@common/outbox/interfaces/outbox.interface';
import type { IQueueResponse } from '@common/queue/interfaces/queue.interface';
import type { IActivityLogActorPayload } from '@modules/activity-log/interfaces/activity-log.interface';
import {
    EnumProjectMemberRole,
    EnumWorkspaceMemberRole,
} from '@generated/prisma-client/client';
import type {
    EnumQueueName,
    Prisma,
    Workspace,
    WorkspaceMember,
} from '@generated/prisma-client/client';
import type { IRequestStorePatch } from '@common/request/interfaces/request.interface';
import type {
    WorkspaceInvitePreviewInclude,
    WorkspaceInviteUserListSelect,
    WorkspaceJoinRequestWithUserRecipientInclude,
    WorkspaceMemberWithUserRecipientInclude,
    WorkspaceMemberWithUserStateInclude,
    WorkspaceRefSelect,
} from '@modules/workspace/constants/workspace.constant';
import type {
    IUserMember,
    IUserMemberView,
} from '@modules/user/interfaces/user.interface';
import { EnumWorkspaceInviteExpiry } from '@modules/workspace/enums/workspace.enum';
import type { EnumWorkspaceProcess } from '@modules/workspace/enums/workspace.enum';

export type IWorkspaceRef = Prisma.WorkspaceGetPayload<{
    select: typeof WorkspaceRefSelect;
}>;

export interface IWorkspaceContext {
    workspaceId: string;
    workspace: Workspace;
    workspaceMember: WorkspaceMember;
}

export type IWorkspaceContextPatch = IRequestStorePatch<IWorkspaceContext>;

export interface IWorkspaceWithMembers extends Workspace {
    members: WorkspaceMember[];
}

export interface IWorkspaceMember extends WorkspaceMember {
    user: IUserMember;
}

export interface IWorkspaceMemberView extends WorkspaceMember {
    user: IUserMemberView;
}

export interface IWorkspaceWithJoinMembers extends Workspace {
    members: Pick<WorkspaceMember, 'userId' | 'role'>[];
}

export interface IWorkspaceJoinable {
    workspace: Workspace;
    reviewerIds: string[];
}

export type IWorkspaceTransferMember = Prisma.WorkspaceMemberGetPayload<{
    include: typeof WorkspaceMemberWithUserStateInclude;
}>;

export interface IWorkspaceOwnerSwap {
    ownerMember: WorkspaceMember;
    targetMember: WorkspaceMember;
}

export interface IWorkspaceTransfer extends IWorkspaceOwnerSwap {
    isPersonal: boolean;
}

export type IWorkspaceWithTransferMembers = Workspace & {
    members: IWorkspaceTransferMember[];
};

export type IWorkspaceMemberWithEmail = Prisma.WorkspaceMemberGetPayload<{
    include: typeof WorkspaceMemberWithUserRecipientInclude;
}>;

export type IWorkspaceJoinRequestWithEmail =
    Prisma.WorkspaceJoinRequestGetPayload<{
        include: typeof WorkspaceJoinRequestWithUserRecipientInclude;
    }>;

export type IWorkspaceInviteList = Prisma.WorkspaceInviteGetPayload<{
    select: typeof WorkspaceInviteUserListSelect;
}>;

export type IWorkspaceInvitePreview = Prisma.WorkspaceInviteGetPayload<{
    include: typeof WorkspaceInvitePreviewInclude;
}>;

export interface IWorkspaceInviteNotice {
    workspaceName: string;
    inviterName: string;
    inviteeUserId: string | null;
}

export interface IWorkspaceInviteTokenData {
    token: string;
    hashedToken: string;
    reference: string;
    expiredAt: Date;
    claimLink: string;
    signUpLink: string;
}

export interface IWorkspaceInvitePrepared {
    workspaceInviteId: string;
    nonce: string;
    expiresInDays: number;
}

export interface IWorkspaceCreate {
    name: string;
    description: string | null;
    isPublic: boolean | null;
}

export interface IWorkspaceOwnedUser {
    userId: string;
    workspaceId: string;
    name: string;
    slug: string;
}

export interface IWorkspaceOwned {
    workspaceId: string;
    isPersonal: boolean;
    hasOtherMembers: boolean;
}

export interface IWorkspaceUpdate {
    name: string;
    description: string | null;
}

export interface IWorkspaceInviteCreate {
    email: Lowercase<string>;
    workspaceRole: EnumWorkspaceMemberRole;
    projectId: string | null;
    projectRole: EnumProjectMemberRole | null;
    expiryDuration: EnumWorkspaceInviteExpiry | null;
}

export interface IWorkspaceInviteCreateData {
    workspaceInviteId: string;
    workspaceId: string;
    email: string;
    workspaceRole: EnumWorkspaceMemberRole;
    projectId: string | null;
    projectRole: EnumProjectMemberRole | null;
    hashedToken: string;
    reference: string;
    expiredAt: Date;
    invitedByUserId: string;
    nonce: string;
}

export interface IWorkspaceInvitePreviewSummary {
    workspaceName: string;
    inviterName: string;
    workspaceRole: EnumWorkspaceMemberRole;
    expiredAt: Date;
}

export interface IWorkspaceJoinRequestCreate {
    workspaceId: string;
    message: string | null;
}

export interface IWorkspaceJoinRequestPrepared {
    nonce: string;
    expiredAt: Date;
}

export interface IWorkspaceJoinRequestNotice {
    workspaceName: string;
    requesterName: string;
    reviewerIds: string[];
}

export interface IWorkspaceJoinRequestCreateData {
    workspaceId: string;
    userId: string;
    message: string | null;
    expiredAt: Date;
    nonce: string;
}

export interface IWorkspaceExpireStaleInvitesQueueResponse extends IQueueResponse {
    countExpiredInvites: number;
}

export interface IWorkspaceExpireStaleJoinRequestsQueueResponse extends IQueueResponse {
    countExpiredJoinRequests: number;
}

export interface IWorkspaceSoftDeletePayload {
    workspaceId: string;
    deletedBy: string;
    activityLog: IActivityLogActorPayload;
}

export interface IWorkspaceSoftDeleteEffect extends IOutboxEffect {
    queue: typeof EnumQueueName.workspace;
    name: EnumWorkspaceProcess.softDelete;
    data: IWorkspaceSoftDeletePayload;
}
