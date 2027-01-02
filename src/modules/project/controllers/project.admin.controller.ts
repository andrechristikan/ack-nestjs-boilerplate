import type { ProjectAdminListRequestDto } from '@modules/project/dtos/request/project.admin-list.request.dto';
import { ProjectAdminListRequestSchema } from '@modules/project/dtos/request/project.admin-list.request.dto';
import { Doc } from '@common/doc/decorators/doc.decorator';
import { RequestThrottleProtected } from '@common/request/decorators/request.decorator';
import { DatabaseMongoIdSchema } from '@common/database/validations/database.mongo-id.validation';
import {
    Response,
    ResponsePagination,
} from '@common/response/decorators/response.decorator';
import type {
    IResponsePaginationReturn,
    IResponseReturn,
} from '@common/response/interfaces/response.interface';
import {
    EnumPolicyAction,
    EnumPolicySubject,
    EnumRoleType,
} from '@generated/prisma-client/client';
import type { Project } from '@generated/prisma-client/client';
import { ApiKeyProtected } from '@modules/api-key/decorators/api-key.decorator';
import { AuthJwtAccessProtected } from '@modules/auth/decorators/auth.jwt.decorator';
import { PolicyProtected } from '@modules/policy/decorators/policy.decorator';
import { ProjectResponseSchema } from '@modules/project/dtos/response/project.response.dto';
import { ProjectGetByIdByAdminUseCase } from '@modules/project/use-cases/project.get-by-id-by-admin.use-case';
import { ProjectGetListOffsetByAdminUseCase } from '@modules/project/use-cases/project.get-list-offset-by-admin.use-case';
import { RoleProtected } from '@modules/role/decorators/role.decorator';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import { UserProtected } from '@modules/user/decorators/user.decorator';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('modules.admin.project')
@Controller({
    version: '1',
    path: '/project',
})
export class ProjectAdminController {
    constructor(
        private readonly projectGetListOffsetByAdminUseCase: ProjectGetListOffsetByAdminUseCase,
        private readonly projectGetByIdByAdminUseCase: ProjectGetByIdByAdminUseCase
    ) {}

    @Doc({
        summary:
            'admin list all projects (read-only); optional workspace id filter',
        description:
            'orderBy presets: latest (createdAt descending, default), name (name ascending).',
    })
    @ResponsePagination('project.listByAdmin', {
        schema: ProjectResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.project,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @Query({ schema: ProjectAdminListRequestSchema })
        query: ProjectAdminListRequestDto
    ): Promise<IResponsePaginationReturn<Project>> {
        return this.projectGetListOffsetByAdminUseCase.execute(query);
    }

    @Doc({
        summary: 'admin get a project by id (read-only, includes soft-deleted)',
    })
    @Response('project.getByAdmin', {
        schema: ProjectResponseSchema,
    })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.project,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/get/:projectId')
    async get(
        @Param('projectId', { schema: DatabaseMongoIdSchema })
        projectId: string
    ): Promise<IResponseReturn<Project>> {
        return this.projectGetByIdByAdminUseCase.execute(projectId);
    }
}
