import type { ActivityLogAdminListRequestDto } from '@modules/activity-log/dtos/request/activity-log.admin-list.request.dto';
import { ActivityLogAdminListRequestSchema } from '@modules/activity-log/dtos/request/activity-log.admin-list.request.dto';
import type { ActivityLogAdminWorkspaceListRequestDto } from '@modules/activity-log/dtos/request/activity-log.admin-workspace-list.request.dto';
import { ActivityLogAdminWorkspaceListRequestSchema } from '@modules/activity-log/dtos/request/activity-log.admin-workspace-list.request.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { RequestThrottleProtected } from '@common/request/decorators/request.decorator';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import { ResponsePagination } from '@common/response/decorators/response.decorator';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { ActivityLogResponseSchema } from '@modules/activity-log/dtos/response/activity-log.response.dto';
import type { ActivityLogResponseDto } from '@modules/activity-log/dtos/response/activity-log.response.dto';
import { ActivityLogGetListOffsetByApiKeyUseCase } from '@modules/activity-log/use-cases/activity-log.get-list-offset-by-api-key.use-case';
import { ActivityLogGetListOffsetByUserUseCase } from '@modules/activity-log/use-cases/activity-log.get-list-offset-by-user.use-case';
import { ActivityLogGetListOffsetByWorkspaceUseCase } from '@modules/activity-log/use-cases/activity-log.get-list-offset-by-workspace.use-case';
import { ApiKeyProtected } from '@modules/api-key/decorators/api-key.decorator';
import { AuthJwtAccessProtected } from '@modules/auth/decorators/auth.jwt.decorator';
import { PolicyProtected } from '@modules/policy/decorators/policy.decorator';
import { RoleProtected } from '@modules/role/decorators/role.decorator';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import { UserProtected } from '@modules/user/decorators/user.decorator';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
} from '@generated/prisma-client/client';

@ApiTags('modules.admin.activityLog')
@Controller({
    version: '1',
    path: '/activity-log',
})
export class ActivityLogAdminController {
    constructor(
        private readonly activityLogGetListOffsetByApiKeyUseCase: ActivityLogGetListOffsetByApiKeyUseCase,
        private readonly activityLogGetListOffsetByUserUseCase: ActivityLogGetListOffsetByUserUseCase,
        private readonly activityLogGetListOffsetByWorkspaceUseCase: ActivityLogGetListOffsetByWorkspaceUseCase
    ) {}

    @Doc({
        summary: 'get all activity logs of a user',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('activityLog.listByUser', {
        schema: ActivityLogResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected(
        {
            subject: EnumPolicySubject.user,
            action: [EnumPolicyAction.read],
        },
        {
            subject: EnumPolicySubject.activityLog,
            action: [EnumPolicyAction.read],
        }
    )
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/user/:userId/list')
    async listByUser(
        @Param('userId', { schema: DatabaseMongoIdSchema })
        userId: string,
        @Query({ schema: ActivityLogAdminListRequestSchema })
        query: ActivityLogAdminListRequestDto
    ): Promise<IResponsePaginationReturn<ActivityLogResponseDto>> {
        return this.activityLogGetListOffsetByUserUseCase.execute(
            userId,
            query
        );
    }

    @Doc({
        summary: 'get all activity logs of a workspace',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('activityLog.listByWorkspace', {
        schema: ActivityLogResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected(
        {
            subject: EnumPolicySubject.workspace,
            action: [EnumPolicyAction.read],
        },
        {
            subject: EnumPolicySubject.activityLog,
            action: [EnumPolicyAction.read],
        }
    )
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/workspace/:workspaceId/list')
    async listByWorkspace(
        @Param('workspaceId', { schema: DatabaseMongoIdSchema })
        workspaceId: string,
        @Query({ schema: ActivityLogAdminWorkspaceListRequestSchema })
        query: ActivityLogAdminWorkspaceListRequestDto
    ): Promise<IResponsePaginationReturn<ActivityLogResponseDto>> {
        return this.activityLogGetListOffsetByWorkspaceUseCase.execute(
            workspaceId,
            query
        );
    }

    @Doc({
        summary: 'get all activity logs of an api key',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('activityLog.listByApiKey', {
        schema: ActivityLogResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected(
        {
            subject: EnumPolicySubject.apiKey,
            action: [EnumPolicyAction.read],
        },
        {
            subject: EnumPolicySubject.activityLog,
            action: [EnumPolicyAction.read],
        }
    )
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/api-key/:apiKeyId/list')
    async listByApiKey(
        @Param('apiKeyId', { schema: DatabaseMongoIdSchema })
        apiKeyId: string,
        @Query({ schema: ActivityLogAdminListRequestSchema })
        query: ActivityLogAdminListRequestDto
    ): Promise<IResponsePaginationReturn<ActivityLogResponseDto>> {
        return this.activityLogGetListOffsetByApiKeyUseCase.execute(
            apiKeyId,
            query
        );
    }
}
