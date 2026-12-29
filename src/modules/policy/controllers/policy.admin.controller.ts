import { Doc } from '@common/doc/decorators/doc.decorator';
import {
    RequestContext,
    RequestThrottleProtected,
} from '@common/request/decorators/request.decorator';
import type { IRequestContext } from '@common/request/interfaces/request.interface';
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
import {
    ApiKeyContext,
    ApiKeyProtected,
} from '@modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessContext,
    AuthJwtAccessProtected,
} from '@modules/auth/decorators/auth.jwt.decorator';
import { PolicyProtected } from '@modules/policy/decorators/policy.decorator';
import { PolicySchema } from '@modules/policy/dtos/policy.dto';
import type { PolicyDto } from '@modules/policy/dtos/policy.dto';
import { PolicyRequestSchema } from '@modules/policy/dtos/request/policy.request.dto';
import type { PolicyRequestDto } from '@modules/policy/dtos/request/policy.request.dto';
import { PolicyUpdateRequestSchema } from '@modules/policy/dtos/request/policy.update.request.dto';
import type { PolicyUpdateRequestDto } from '@modules/policy/dtos/request/policy.update.request.dto';
import { PolicyAdminListRequestSchema } from '@modules/policy/dtos/request/policy.admin-list.request.dto';
import type { PolicyAdminListRequestDto } from '@modules/policy/dtos/request/policy.admin-list.request.dto';
import { PolicyGetListOffsetByAdminUseCase } from '@modules/policy/use-cases/policy.get-list-offset-by-admin.use-case';
import { PolicyCreateByAdminUseCase } from '@modules/policy/use-cases/policy.create-by-admin.use-case';
import { PolicyUpdateByAdminUseCase } from '@modules/policy/use-cases/policy.update-by-admin.use-case';
import { PolicyDeleteByAdminUseCase } from '@modules/policy/use-cases/policy.delete-by-admin.use-case';
import { RoleProtected } from '@modules/role/decorators/role.decorator';
import { TermPolicyAcceptanceProtected } from '@modules/term-policy/decorators/term-policy.decorator';
import {
    UserContext,
    UserProtected,
} from '@modules/user/decorators/user.decorator';
import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Put,
    Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { IApiKeyContext } from '@modules/api-key/interfaces/api-key.interface';
import type { IAuthJwtAccessContext } from '@modules/auth/interfaces/auth.interface';
import type { IUserContext } from '@modules/user/interfaces/user.interface';

@ApiTags('modules.admin.role.policy')
@Controller({
    version: '1',
    path: '/role/:roleId/policy',
})
export class PolicyAdminController {
    constructor(
        private readonly policyGetListOffsetByAdminUseCase: PolicyGetListOffsetByAdminUseCase,
        private readonly policyCreateByAdminUseCase: PolicyCreateByAdminUseCase,
        private readonly policyUpdateByAdminUseCase: PolicyUpdateByAdminUseCase,
        private readonly policyDeleteByAdminUseCase: PolicyDeleteByAdminUseCase
    ) {}

    @Doc({
        summary: 'get all policies granted by a role',
        description: 'orderBy presets: subject (subject ascending, default).',
    })
    @ResponsePagination('policy.listByRole', { schema: PolicySchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.role,
        action: [EnumPolicyAction.read],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/list')
    async list(
        @Param('roleId', { schema: DatabaseMongoIdSchema })
        roleId: string,
        @Query({ schema: PolicyAdminListRequestSchema })
        query: PolicyAdminListRequestDto
    ): Promise<IResponsePaginationReturn<PolicyDto>> {
        return this.policyGetListOffsetByAdminUseCase.execute(roleId, query);
    }

    @Doc({ summary: 'grant a policy to a role' })
    @Response('policy.create', { schema: PolicySchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.role,
        action: [EnumPolicyAction.read, EnumPolicyAction.create],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/create')
    async create(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Param('roleId', { schema: DatabaseMongoIdSchema })
        roleId: string,
        @Body({ schema: PolicyRequestSchema })
        body: PolicyRequestDto
    ): Promise<IResponseReturn<PolicyDto>> {
        return this.policyCreateByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            roleId,
            body
        );
    }

    @Doc({ summary: 'update the action list of a role policy' })
    @Response('policy.update', { schema: PolicySchema })
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.role,
        action: [EnumPolicyAction.read, EnumPolicyAction.update],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/update/:policyId')
    async update(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Param('roleId', { schema: DatabaseMongoIdSchema })
        roleId: string,
        @Param('policyId', { schema: DatabaseMongoIdSchema })
        policyId: string,
        @Body({ schema: PolicyUpdateRequestSchema })
        body: PolicyUpdateRequestDto
    ): Promise<IResponseReturn<PolicyDto>> {
        return this.policyUpdateByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            roleId,
            policyId,
            body
        );
    }

    @Doc({ summary: 'revoke a policy from a role' })
    @Response('policy.delete')
    @TermPolicyAcceptanceProtected()
    @PolicyProtected({
        subject: EnumPolicySubject.role,
        action: [EnumPolicyAction.read, EnumPolicyAction.delete],
    })
    @RoleProtected(EnumRoleType.admin)
    @UserProtected()
    @RequestThrottleProtected({ user: true })
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/delete/:policyId')
    async delete(
        @RequestContext() requestContext: IRequestContext,
        @ApiKeyContext() apiKeyContext: IApiKeyContext,
        @AuthJwtAccessContext() authContext: IAuthJwtAccessContext,
        @UserContext() userContext: IUserContext,
        @Param('roleId', { schema: DatabaseMongoIdSchema })
        roleId: string,
        @Param('policyId', { schema: DatabaseMongoIdSchema })
        policyId: string
    ): Promise<IResponseReturn<void>> {
        return this.policyDeleteByAdminUseCase.execute(
            requestContext,
            apiKeyContext,
            authContext,
            userContext,
            roleId,
            policyId
        );
    }
}
