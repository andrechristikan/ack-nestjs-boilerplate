import {
    EnumWorkspaceJoinRejectReason,
    EnumWorkspaceJoinRequestStatus,
} from '@generated/prisma-client/client';
import { WorkspaceJoinRequestResponseSchema } from '@modules/workspace/dtos/response/workspace.join-request.response.dto';

describe('WorkspaceJoinRequestResponseSchema', () => {
    const row = {
        id: 'join-request-1',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        createdBy: 'user-1',
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedBy: 'user-1',
        workspaceId: 'workspace-1',
        userId: 'user-1',
        status: EnumWorkspaceJoinRequestStatus.pending,
        message: 'Please let me in',
        rejectReasonCode: null,
        reviewedByUserId: null,
        reviewedAt: null,
        expiredAt: new Date('2026-01-09T00:00:00.000Z'),
    };

    it('parses a row into exactly the declared fields', () => {
        const result = WorkspaceJoinRequestResponseSchema.parse(row);

        expect(result).toEqual(row);
    });

    it('allows a rejected outcome with reviewer fields set', () => {
        const rejected = {
            ...row,
            status: EnumWorkspaceJoinRequestStatus.rejected,
            rejectReasonCode: EnumWorkspaceJoinRejectReason.wrongWorkspace,
            reviewedByUserId: 'user-2',
            reviewedAt: new Date('2026-01-03T00:00:00.000Z'),
        };

        const result = WorkspaceJoinRequestResponseSchema.parse(rejected);

        expect(result).toEqual(rejected);
    });

    it('strips deletedAt, deletedBy, and an undeclared key', () => {
        const result = WorkspaceJoinRequestResponseSchema.parse({
            ...row,
            deletedAt: new Date('2026-03-01T00:00:00.000Z'),
            deletedBy: 'user-2',
            extra: true,
        });

        expect(result).toEqual(row);
    });

    it('declares the description and example of every field', () => {
        expect(WorkspaceJoinRequestResponseSchema.shape.id.meta()).toEqual({
            description: 'Database document identifier',
            example: expect.any(String),
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.createdAt.meta()
        ).toEqual({
            description: 'Date created at',
            example: expect.any(Date),
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.createdBy.meta()
        ).toEqual({
            description: 'created by',
            example: expect.any(String),
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.updatedAt.meta()
        ).toEqual({
            description: 'Date updated at',
            example: expect.any(Date),
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.updatedBy.meta()
        ).toEqual({
            description: 'updated by',
            example: expect.any(String),
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.workspaceId.meta()
        ).toEqual({
            description: 'Identifier of the workspace the join request targets',
            example: expect.any(String),
        });
        expect(WorkspaceJoinRequestResponseSchema.shape.userId.meta()).toEqual({
            description:
                'Identifier of the user who submitted the join request',
            example: expect.any(String),
        });
        expect(WorkspaceJoinRequestResponseSchema.shape.status.meta()).toEqual({
            description: 'Current status of the join request',
            example: 'pending',
        });
        expect(WorkspaceJoinRequestResponseSchema.shape.message.meta()).toEqual(
            {
                description: 'Optional message from the requester',
                example: expect.any(String),
            }
        );
        expect(
            WorkspaceJoinRequestResponseSchema.shape.rejectReasonCode.meta()
        ).toEqual({
            description: 'Coded reason when the join request was rejected',
            example: 'wrongWorkspace',
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.reviewedByUserId.meta()
        ).toEqual({
            description: 'Identifier of the user who reviewed the join request',
            example: expect.any(String),
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.reviewedAt.meta()
        ).toEqual({
            description: 'When the join request was reviewed',
            example: expect.any(Date),
        });
        expect(
            WorkspaceJoinRequestResponseSchema.shape.expiredAt.meta()
        ).toEqual({
            description: 'When the pending join request expires',
            example: expect.any(Date),
        });
    });
});
