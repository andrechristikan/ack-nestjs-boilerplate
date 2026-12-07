import type { ActivityLogSharedListRequestDto } from '@modules/activity-log/dtos/request/activity-log.shared-list.request.dto';
import { ActivityLogSharedListRequestSchema } from '@modules/activity-log/dtos/request/activity-log.shared-list.request.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { RequestThrottleProtected } from '@common/request/decorators/request.decorator';
import { ResponsePagination } from '@common/response/decorators/response.decorator';
import type { IResponsePaginationReturn } from '@common/response/interfaces/response.interface';
import { ActivityLogResponseSchema } from '@modules/activity-log/dtos/response/activity-log.response.dto';
import type { ActivityLogResponseDto } from '@modules/activity-log/dtos/response/activity-log.response.dto';
import { ActivityLogGetListCursorByUserUseCase } from '@modules/activity-log/use-cases/activity-log.get-list-cursor-by-user.use-case';
import { ActivityLogGetListCursorByWorkspaceUseCase } from '@modules/activity-log/use-cases/activity-log.get-list-cursor-by-workspace.use-case';
import { ApiKeyProtected } from '@modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessContext,
    AuthJwtAccessProtected,
} from '@modules/auth/decorators/auth.jwt.decorator';
import { FeatureFlagProtected } from '@modules/feature-flag/decorators/feature-flag.decorator';
import { EnumFeatureFlagKey } from '@modules/feature-flag/enums/feature-flag.enum';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import { UserProtected } from '@modules/user/decorators/user.decorator';
import {
    WorkspaceContext,
    WorkspaceProtected,
} from '@modules/workspace/decorators/workspace.decorator';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import type { IWorkspaceContext } from '@modules/workspace/interfaces/workspace.interface';

@ApiTags('modules.shared.user.activityLog')
@Controller({
    version: '1',
    path: '/user/activity-log',
})
export class ActivityLogSharedController {
    constructor(
        private readonly activityLogGetListCursorByUserUseCase: ActivityLogGetListCursorByUserUseCase,
        private readonly activityLogGetListCursorByWorkspaceUseCase: ActivityLogGetListCursorByWorkspaceUseCase
    ) {}

    @Doc({
        summary: 'get my own activity logs',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('activityLog.listSelf', {
        schema: ActivityLogResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async listSelf(
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @Query({ schema: ActivityLogSharedListRequestSchema })
        query: ActivityLogSharedListRequestDto
    ): Promise<IResponsePaginationReturn<ActivityLogResponseDto>> {
        return this.activityLogGetListCursorByUserUseCase.execute(
            authContext,
            query
        );
    }

    @Doc({
        summary: 'get my own activity logs in the current workspace',
        description: 'orderBy presets: latest (createdAt descending, default).',
    })
    @ResponsePagination('activityLog.listSelfByWorkspace', {
        schema: ActivityLogResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @WorkspaceProtected()
    @UserProtected()
    @FeatureFlagProtected(EnumFeatureFlagKey.workspace)
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/workspace/list')
    async listSelfByWorkspace(
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @WorkspaceContext() workspaceContext: IWorkspaceContext,
        @Query({ schema: ActivityLogSharedListRequestSchema })
        query: ActivityLogSharedListRequestDto
    ): Promise<IResponsePaginationReturn<ActivityLogResponseDto>> {
        return this.activityLogGetListCursorByWorkspaceUseCase.execute(
            authContext,
            workspaceContext,
            query
        );
    }
}
